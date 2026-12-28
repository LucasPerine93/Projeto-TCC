import { randomUUID } from 'node:crypto';
import type { CasoDetalhe, ListaCasos } from '@sst/contracts';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { exigir } from '../src/ambiente.ts';
import { agruparRegistros, type Registro } from '../src/portal/casos.ts';
import { banco, bancoLimpo, criarAppTeste } from './auxiliar.ts';

const ORIGEM = 'http://localhost:5173';
const DEVICE = exigir('SEED_DEVICE_ID');
const P = '/api/v1/portal';
let app: ReturnType<typeof criarAppTeste>;
beforeEach(async () => {
  await bancoLimpo();
  app = criarAppTeste({ origens: [ORIGEM] });
});

async function entrar(papel: 'ADMIN' | 'TECNICO' | 'OPERADOR' = 'TECNICO') {
  const agente = request.agent(app);
  await agente.post('/api/v1/auth/login').set('Origin', ORIGEM).send({ email: exigir(`SEED_${papel}_EMAIL`), senha: exigir(`SEED_${papel}_PASSWORD`) }).expect(200);
  return agente;
}
type Agente = Awaited<ReturnType<typeof entrar>>;
const enviar = (a: Agente, metodo: 'post' | 'put', url: string, corpo: object = {}) => a[metodo](`${P}${url}`).set('Origin', ORIGEM).send(corpo);

/** 23/12/2026, hora local de São Paulo. */
const as = (hora: string, dia = '2026-12-23') => new Date(`${dia}T${hora.length === 5 ? `${hora}:00` : hora}-03:00`);
type Extra = Partial<{ eventType: 'PPE_MISSING' | 'ZONE_INTRUSION' | 'INDETERMINATE'; zoneId: string; fim: string | null; helmet: 'PRESENT' | 'NOT_DETECTED' | 'UNKNOWN'; vest: 'PRESENT' | 'NOT_DETECTED' | 'UNKNOWN'; dia: string; trackRef: string }>;
/** Uma ocorrência com o seu encerramento um minuto depois, a menos que `fim` diga outra coisa. */
async function ocorrencia(hora: string, { eventType = 'ZONE_INTRUSION', zoneId = 'Z03', fim, helmet = 'NOT_DETECTED', vest = 'PRESENT', dia, trackRef = 't-1' }: Extra = {}) {
  const eventId = randomUUID();
  const capturedAt = as(hora, dia);
  const base = { deviceId: DEVICE, zoneId, zoneVersion: 1, xMeters: 4, zMeters: 5, trackRef };
  await banco.detectionEvent.create({ data: { ...base, eventId, eventType, capturedAt, helmet, vest } });
  if (fim !== null) await banco.detectionEvent.create({ data: { ...base, eventId: randomUUID(), eventType: 'EVENT_RESOLVED', capturedAt: fim ? as(fim, dia) : new Date(+capturedAt + 60_000), relatedEventId: eventId } });
  return eventId;
}
const DIA = 'de=2026-12-23T03:00:00Z&ate=2026-12-24T03:00:00Z';
const listar = async (a: Agente, q = DIA) => (await a.get(`${P}/casos?${q}`).expect(200)).body as ListaCasos;
const abrir = async (a: Agente, id: string) => (await a.get(`${P}/casos/${id}`).expect(200)).body as CasoDetalhe;
const idsDe = (c: CasoDetalhe) => c.registrosLista.map((r) => r.eventId);
const tecnico = () => banco.user.findFirstOrThrow({ where: { role: 'TECNICO_SST' } });
const TRATAR = async (eventIds: string[]) => ({ desfecho: 'TRATATIVA', eventIds, acao: { kind: 'OTHER', description: 'Refazer a marcação do piso', ownerId: (await tecnico()).id } });
const contar = async () => ({ resolucoes: await banco.caseResolution.count(), tratativas: await banco.incident.count(), acoes: await banco.correctiveAction.count(), auditoria: await banco.auditLog.count({ where: { action: { in: ['CASE_RESOLVE', 'INCIDENT_CREATE', 'ACTION_CREATE'] } } }) });

describe('agrupamento', () => {
  let n = 0;
  const reg = (hora: string, extra: Partial<Registro> = {}): Registro => ({
    eventId: String(++n), deviceId: 'a', eventType: 'ZONE_INTRUSION', capturedAt: as(hora), fim: null, zoneId: 'Z03', zoneVersion: 1, x: 1, z: 1,
    helmet: 'PRESENT', vest: 'PRESENT', trackRef: null, incidentId: null, resolutionId: null, motivo: null, ...extra,
  });
  const tamanhos = (l: Registro[], minutos = 5) => agruparRegistros(l, minutos).map((g) => g.length);

  it('conta o intervalo a partir do fim do anterior, ou do começo se o fim não foi registrado', () => {
    expect(tamanhos([reg('14:00'), reg('14:05')])).toEqual([2]);
    expect(tamanhos([reg('14:00'), reg('14:05:01')])).toEqual([1, 1]);
    expect(tamanhos([reg('14:00', { fim: as('14:10') }), reg('14:15')])).toEqual([2]);
    expect(tamanhos([reg('14:00'), reg('14:03')], 2)).toEqual([1, 1]);
  });
  it('não passa de 60 minutos, mesmo com registros sem parar', () => {
    expect(tamanhos(Array.from({ length: 31 }, (_, i) => reg(`${14 + Math.floor((i * 3) / 60)}:${String((i * 3) % 60).padStart(2, '0')}`)))).toEqual([21, 10]);
  });
  it('separa placa, zona, tipo e dia', () => {
    expect(tamanhos([reg('14:00'), reg('14:01', { deviceId: 'b' }), reg('14:01', { zoneId: 'Z02' }), reg('14:01', { eventType: 'PPE_MISSING' }), reg('14:02')])).toEqual([2, 1, 1, 1]);
    expect(tamanhos([reg('23:59'), { ...reg('00:01'), capturedAt: as('00:01', '2026-12-24') }])).toEqual([1, 1]);
  });
});

describe('GET /portal/casos', () => {
  it('junta os registros, resume o EPI e soma o tempo; zona de risco vem primeiro', async () => {
    await ocorrencia('14:00', { eventType: 'PPE_MISSING', zoneId: 'Z02' });
    await ocorrencia('14:02', { eventType: 'PPE_MISSING', zoneId: 'Z02' });
    await ocorrencia('15:00', { helmet: 'PRESENT', vest: 'UNKNOWN', fim: '15:02', trackRef: 't-7' });
    const doMeio = await ocorrencia('15:04', { helmet: 'NOT_DETECTED', fim: '15:05' });
    await ocorrencia('16:00', { eventType: 'INDETERMINATE' }); // sem verificação não é ocorrência nem caso
    const a = await entrar('OPERADOR');
    const { total, paraRevisar, itens } = await listar(a);
    expect([total, paraRevisar]).toEqual([2, 2]);
    expect(itens.map((c) => [c.zone!.id, c.registros])).toEqual([['Z03', 2], ['Z02', 2]]);
    expect(itens[0]).toMatchObject({ duracaoS: 300, tempoSomadoS: 180, semFim: 0, epi: { helmet: { estado: 'SEM', exigido: 2, faltou: 1, semVerificacao: 0 }, vest: { estado: 'SEM_VERIFICACAO', faltou: 0, semVerificacao: 1 } }, quadro: { eventId: doMeio }, situacao: 'REVISAR', simulado: true });
    const detalhe = await abrir(a, doMeio);
    expect(detalhe).toMatchObject({ id: itens[0]!.id, registros: 2, rastros: 2 });
  });

  it('a lista traz os casos para revisar antes dos resolvidos, mesmo quando o limite corta', async () => {
    const resolvido = await ocorrencia('10:00'); // zona de risco: sem a regra, viria primeiro
    const aberto = await ocorrencia('11:00', { eventType: 'PPE_MISSING', zoneId: 'Z02' });
    const a = await entrar();
    await enviar(a, 'post', `/casos/${resolvido}/resolver`, { desfecho: 'REGISTRO', eventIds: [resolvido] }).expect(201);
    expect((await listar(a)).itens.map((c) => c.id)).toEqual([aberto, resolvido]);
    expect(await listar(a, `${DIA}&limite=1`)).toMatchObject({ total: 2, paraRevisar: 1, itens: [{ id: aberto }] });
  });

  it('EPI que a zona não exige aparece como não exigido', async () => {
    await ocorrencia('10:00', { eventType: 'PPE_MISSING', zoneId: 'Z01', helmet: 'NOT_DETECTED', vest: 'NOT_DETECTED' });
    expect((await listar(await entrar())).itens[0]!.epi).toMatchObject({ helmet: { estado: 'NAO_EXIGIDO', exigido: 0 }, vest: { estado: 'SEM', exigido: 1, faltou: 1 } });
  });

  it('registro sem fim não ganha duração inventada', async () => {
    await ocorrencia('14:00');
    const id = await ocorrencia('14:03', { fim: null });
    expect(await abrir(await entrar(), id)).toMatchObject({ registros: 2, semFim: 1, fim: null, duracaoS: null, tempoSomadoS: 60 });
  });

  it('caso em que nenhum registro tem fim abre sem fim, sem duração e sem tempo somado', async () => {
    const id = await ocorrencia('14:00', { fim: null });
    expect(await abrir(await entrar(), id)).toMatchObject({ registros: 1, semFim: 1, fim: null, duracaoS: null, tempoSomadoS: 0, registrosLista: [{ fim: null }] });
  });

  it('o quadro usa o contorno e o EPI da versão da zona que valia no registro, não os de hoje', async () => {
    const antigo = (await banco.zoneVersion.findFirstOrThrow({ where: { zoneId: 'Z03', version: 1 } })).polygonXZ;
    const id = await ocorrencia('14:00', { helmet: 'NOT_DETECTED' });
    const admin = await entrar('ADMIN');
    const atual = (await admin.get(`${P}/zonas`)).body.find((z: { id: string }) => z.id === 'Z03');
    const novo = [{ x: 1, z: 1 }, { x: 2, z: 1 }, { x: 2, z: 2 }];
    await enviar(admin, 'put', '/zonas/Z03', { name: atual.name, severity: atual.severity, restricted: false, polygonXZ: novo, requiredEpi: ['VEST'], versaoBase: 1 }).expect(200);
    const depois = randomUUID();
    await banco.detectionEvent.create({ data: { eventId: depois, deviceId: DEVICE, eventType: 'ZONE_INTRUSION', capturedAt: as('14:01:30'), zoneId: 'Z03', zoneVersion: 2, xMeters: 1.5, zMeters: 1.2, helmet: 'PRESENT', vest: 'PRESENT' } });
    const c = await abrir(admin, id);
    expect(c.registrosLista.map((r) => r.zona)).toEqual([{ polygonXZ: antigo, restricted: true }, { polygonXZ: novo, restricted: false }]);
    expect(c.registrosLista.map((r) => r.requiredEpi)).toEqual([['HELMET', 'VEST'], ['VEST']]);
    expect(c.quadro).toMatchObject({ eventId: id, zona: { polygonXZ: antigo } });
  });

  it('registro atrasado pode juntar dois casos ainda não resolvidos, e o endereço antigo continua abrindo', async () => {
    const [x, y] = [await ocorrencia('14:00'), await ocorrencia('14:10')];
    const a = await entrar();
    expect((await listar(a)).total).toBe(2);
    await ocorrencia('14:05');
    expect((await abrir(a, y)).id).toBe(x);
    expect((await listar(a)).total).toBe(1);
  });

  it('o mesmo caso sai igual em qualquer período que o contenha, e só entra no período em que começa', async () => {
    const x = await ocorrencia('11:58');
    await ocorrencia('12:01');
    const a = await entrar();
    const caso = (await listar(a)).itens[0]!;
    expect(caso.registros).toBe(2);
    expect((await listar(a, 'de=2026-12-23T14:00:00Z&ate=2026-12-23T15:00:00Z')).itens).toEqual([caso]);
    expect((await listar(a, 'de=2026-12-23T15:00:00Z&ate=2026-12-23T16:00:00Z')).total).toBe(0);
    expect((await listar(a, `${DIA}&turno=manha`)).itens.map((c) => c.id)).toEqual([x]);
    expect((await listar(a, `${DIA}&turno=tarde`)).total).toBe(0);
  });

  it('registro que não é ocorrência não abre caso', async () => {
    const id = await ocorrencia('10:00', { eventType: 'INDETERMINATE' });
    await (await entrar()).get(`${P}/casos/${id}`).expect(404);
    await (await entrar()).get(`${P}/casos/${randomUUID()}`).expect(404);
  });
});

describe('resolver', () => {
  it('abre a tratativa com a primeira ação, tudo ou nada, com o prazo padrão', async () => {
    const id = await ocorrencia('14:00');
    await ocorrencia('14:03');
    const a = await entrar();
    const pedido = await TRATAR(idsDe(await abrir(a, id)));
    await enviar(a, 'post', `/casos/${id}/resolver`, { ...pedido, acao: { ...pedido.acao, ownerId: randomUUID() } }).expect(422);
    expect(await contar()).toEqual({ resolucoes: 0, tratativas: 0, acoes: 0, auditoria: 0 });

    const { body } = await enviar(a, 'post', `/casos/${id}/resolver`, pedido).expect(201);
    expect(await contar()).toEqual({ resolucoes: 1, tratativas: 1, acoes: 1, auditoria: 3 });
    expect(await abrir(a, id)).toMatchObject({ situacao: 'TRATATIVA', incidentId: body.incidentId, resolucao: { id: body.resolucaoId, por: (await tecnico()).name } });
    const i = await banco.incident.findFirstOrThrow({ include: { actions: true } });
    expect(i).toMatchObject({ status: 'IN_PROGRESS', severity: 'HIGH', title: 'Entrada em zona de risco, Entorno da máquina, 23/12 14:00', actions: [{ description: 'Refazer a marcação do piso', status: 'PENDING' }] });
    const dias = (i.dueAt!.getTime() - Date.now()) / 86_400_000;
    expect(dias).toBeGreaterThan(5);
    expect(dias).toBeLessThanOrEqual(6);
  });

  it('detecção errada marca os registros com o motivo; só registrar não marca nada', async () => {
    const [x, y] = [await ocorrencia('14:00'), await ocorrencia('16:00')];
    const a = await entrar();
    await enviar(a, 'post', `/casos/${x}/resolver`, { desfecho: 'DETECCAO_ERRADA', eventIds: [x] }).expect(400);
    await enviar(a, 'post', `/casos/${x}/resolver`, { desfecho: 'DETECCAO_ERRADA', eventIds: [x], reason: 'REFLECTION' }).expect(201);
    await enviar(a, 'post', `/casos/${y}/resolver`, { desfecho: 'REGISTRO', eventIds: [y], note: 'Visita combinada' }).expect(201);
    expect((await listar(a)).itens.map((c) => c.situacao).sort()).toEqual(['DETECCAO_ERRADA', 'REGISTRADO']);
    expect(await banco.eventReview.findMany({ select: { eventId: true, reason: true } })).toEqual([{ eventId: x, reason: 'REFLECTION' }]);
    expect((await listar(a)).paraRevisar).toBe(0);
  });

  it('duas pessoas ao mesmo tempo: uma grava, a outra recebe o aviso, e nada sai em dobro', async () => {
    const id = await ocorrencia('14:00');
    await ocorrencia('14:03');
    const [tec, adm] = [await entrar('TECNICO'), await entrar('ADMIN')];
    const pedido = await TRATAR(idsDe(await abrir(tec, id)));
    for (let rodada = 0; rodada < 5; rodada++) {
      const antes = await contar();
      const r = await Promise.all([tec, adm, tec, adm].map((a) => enviar(a, 'post', `/casos/${id}/resolver`, pedido)));
      expect(r.map((x) => x.status).sort()).toEqual([201, 409, 409, 409]);
      const vencedora = await banco.caseResolution.findFirstOrThrow({ where: { undoneAt: null }, include: { resolvedBy: true } });
      for (const x of r.filter((x) => x.status === 409)) expect(x.body).toMatchObject({ error: 'CASE_ALREADY_RESOLVED', detail: { por: vencedora.resolvedBy.name, situacao: 'TRATATIVA' } });
      const depois = await contar();
      expect([depois.resolucoes - antes.resolucoes, depois.tratativas - antes.tratativas, depois.acoes - antes.acoes, depois.auditoria - antes.auditoria]).toEqual([1, 1, 1, 3]);
      await enviar(tec, 'post', `/resolucoes/${vencedora.id}/desfazer`).expect(204);
    }
  });

  it('abrir incidente pela linha do tempo e resolver o caso ao mesmo tempo também não grava em dobro', async () => {
    const id = await ocorrencia('14:00');
    const [tec, adm] = [await entrar('TECNICO'), await entrar('ADMIN')];
    const r = await Promise.all([
      enviar(tec, 'post', `/casos/${id}/resolver`, await TRATAR([id])), enviar(adm, 'post', '/incidentes', { title: 'Pela linha do tempo', eventIds: [id] }),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual([201, 409]);
    expect((await contar()).tratativas).toBe(1);
  });

  it('só resolve o que a pessoa viu, e só dentro de um caso', async () => {
    const x = await ocorrencia('14:00');
    const outro = await ocorrencia('16:00');
    const a = await entrar();
    await enviar(a, 'post', `/casos/${x}/resolver`, { desfecho: 'REGISTRO', eventIds: [x, outro] }).expect(409, /CASE_CHANGED/);
    await enviar(a, 'post', `/casos/${x}/resolver`, { desfecho: 'REGISTRO', eventIds: [outro] }).expect(409, /CASE_CHANGED/);
    // Chegou um registro depois que a pessoa abriu a tela: ele não é resolvido sem ninguém olhar.
    const novo = await ocorrencia('14:02');
    await enviar(a, 'post', `/casos/${x}/resolver`, { desfecho: 'REGISTRO', eventIds: [x] }).expect(201);
    expect(await abrir(a, novo)).toMatchObject({ id: novo, registros: 1, situacao: 'REVISAR' });
  });

  it('caso resolvido fica congelado com registro atrasado e com outro agrupamento', async () => {
    const x = await ocorrencia('14:00');
    await ocorrencia('14:04');
    const a = await entrar('ADMIN');
    await enviar(a, 'post', `/casos/${x}/resolver`, { desfecho: 'REGISTRO', eventIds: idsDe(await abrir(a, x)) }).expect(201);
    const congelado = await abrir(a, x);

    const atrasado = await ocorrencia('14:02');
    expect(await abrir(a, x)).toEqual(congelado);
    expect(await abrir(a, atrasado)).toMatchObject({ registros: 1, situacao: 'REVISAR' });
    for (const valor of [1, 30]) {
      await enviar(a, 'put', '/ajustes/agruparMin', { valor }).expect(204);
      expect(await abrir(a, x)).toEqual(congelado);
      expect((await listar(a)).total).toBe(2);
    }
  });
});

describe('desfazer', () => {
  it('apaga a tratativa intocada, solta os registros e guarda o rastro na auditoria', async () => {
    const id = await ocorrencia('14:00');
    const a = await entrar();
    const { body } = await enviar(a, 'post', `/casos/${id}/resolver`, await TRATAR([id])).expect(201);
    await enviar(a, 'post', `/resolucoes/${body.resolucaoId}/desfazer`).expect(204);
    expect(await contar()).toMatchObject({ resolucoes: 1, tratativas: 0, acoes: 0 });
    expect(await abrir(a, id)).toMatchObject({ situacao: 'REVISAR', resolucao: null, incidentId: null });
    expect(await banco.caseResolution.findFirstOrThrow()).toMatchObject({ undoneById: (await tecnico()).id });
    expect((await banco.auditLog.findFirstOrThrow({ where: { action: 'CASE_UNDO' } })).metadata).toMatchObject({ desfecho: 'TREATED', eventos: [id], incidentId: body.incidentId });
    await enviar(a, 'post', `/resolucoes/${body.resolucaoId}/desfazer`).expect(409, /ALREADY_UNDONE/);
    await enviar(a, 'post', `/casos/${id}/resolver`, await TRATAR([id])).expect(201);
  });

  it('não apaga tratativa em que alguém já mexeu', async () => {
    const id = await ocorrencia('14:00');
    const a = await entrar();
    const { body } = await enviar(a, 'post', `/casos/${id}/resolver`, await TRATAR([id])).expect(201);
    const acao = await banco.correctiveAction.findFirstOrThrow();
    await a.patch(`${P}/acoes/${acao.id}`).set('Origin', ORIGEM).send({ status: 'DONE' }).expect(204);
    await enviar(a, 'post', `/resolucoes/${body.resolucaoId}/desfazer`).expect(409, /INCIDENT_CHANGED/);
    expect(await contar()).toMatchObject({ tratativas: 1, acoes: 1 });
    expect((await abrir(a, id)).situacao).toBe('TRATATIVA');
  });

  it('desfazer e mexer na ação ao mesmo tempo: vale um dos dois, nunca uma ação concluída que some', async () => {
    for (let n = 0; n < 5; n++) {
      const id = await ocorrencia(`1${n}:00`);
      const [a, b] = [await entrar(), await entrar('ADMIN')];
      const { body } = await enviar(a, 'post', `/casos/${id}/resolver`, await TRATAR([id])).expect(201);
      const acao = await banco.correctiveAction.findFirstOrThrow({ where: { incidentId: body.incidentId } });
      const [mudou, desfez] = await Promise.all([
        b.patch(`${P}/acoes/${acao.id}`).set('Origin', ORIGEM).send({ status: 'DONE' }), enviar(a, 'post', `/resolucoes/${body.resolucaoId}/desfazer`),
      ]);
      const resta = await banco.correctiveAction.findUnique({ where: { id: acao.id } });
      if (mudou.status === 204) {
        expect(desfez.status).toBe(409);
        expect(resta?.status).toBe('DONE');
      } else {
        expect([mudou.status, desfez.status]).toEqual([404, 204]);
        expect(resta).toBeNull();
      }
    }
  });

  it('remove só as marcações que a resolução criou', async () => {
    const [x, y] = [await ocorrencia('14:00'), await ocorrencia('14:02')];
    const a = await entrar();
    await enviar(a, 'put', `/eventos/${x}/revisao`, { reason: 'OCCLUSION' }).expect(204);
    const { body } = await enviar(a, 'post', `/casos/${x}/resolver`, { desfecho: 'DETECCAO_ERRADA', eventIds: [x, y], reason: 'REFLECTION' }).expect(201);
    expect(await banco.eventReview.count()).toBe(2);
    await enviar(a, 'post', `/resolucoes/${body.resolucaoId}/desfazer`).expect(204);
    expect(await banco.eventReview.findMany({ select: { eventId: true, reason: true } })).toEqual([{ eventId: x, reason: 'OCCLUSION' }]);
  });
});

it('os três papéis leem; só técnico e administração resolvem e desfazem; sem sessão, nada', async () => {
  const id = await ocorrencia('14:00');
  const op = await entrar('OPERADOR');
  await listar(op);
  await enviar(op, 'post', `/casos/${id}/resolver`, { desfecho: 'REGISTRO', eventIds: [id] }).expect(403);
  const { body } = await enviar(await entrar('ADMIN'), 'post', `/casos/${id}/resolver`, { desfecho: 'REGISTRO', eventIds: [id] }).expect(201);
  await enviar(op, 'post', `/resolucoes/${body.resolucaoId}/desfazer`).expect(403);
  await request(app).get(`${P}/casos?${DIA}`).expect(401);
  await request(app).post(`${P}/casos/${id}/resolver`).set('Origin', ORIGEM).send({}).expect(401);
});

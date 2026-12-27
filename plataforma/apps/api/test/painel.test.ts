import { randomUUID } from 'node:crypto';
import { AJUSTES, FiltroPainel, type Ajustes, type Painel } from '@sst/contracts';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { exigir } from '../src/ambiente.ts';
import { valorAjuste } from '../src/portal/ajustes.ts';
import { calcularPainel } from '../src/portal/painel.ts';
import { banco, bancoLimpo, criarAppTeste } from './auxiliar.ts';

const ORIGEM = 'http://localhost:5173';
const DEVICE = exigir('SEED_DEVICE_ID');
const P = '/api/v1/portal';
let app: ReturnType<typeof criarAppTeste>;
beforeEach(async () => {
  await bancoLimpo();
  app = criarAppTeste({ origens: [ORIGEM] });
});
async function entrar(papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') {
  const agente = request.agent(app);
  await agente.post('/api/v1/auth/login').set('Origin', ORIGEM).send({ email: exigir(`SEED_${papel}_EMAIL`), senha: exigir(`SEED_${papel}_PASSWORD`) }).expect(200);
  return agente;
}
const por = (a: Awaited<ReturnType<typeof entrar>>, url: string, corpo: object) => a.put(`${P}${url}`).set('Origin', ORIGEM).send(corpo);

/** Quarta-feira, 23/12/2026, 15h30 em São Paulo. */
const AGORA = new Date('2026-12-23T15:30:00-03:00');
const painel = (f: FiltroPainel = {}, trata = true): Promise<Painel> => calcularPainel(banco, FiltroPainel.parse(f), trata, AGORA);
const as = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`);
/** Minutos seguidos de observação, cada um com `risco` segundos em risco. */
const observar = (dia: string, hora: string, minutos: number, risco: number, extra: Partial<{ zoneId: string; sem: number; pessoas: number }> = {}) =>
  banco.observationAggregate.createMany({
    data: Array.from({ length: minutos }, (_, i) => {
      const presenceSamples = extra.pessoas ?? 60;
      return {
        deviceId: DEVICE, zoneId: extra.zoneId ?? 'Z03', zoneVersion: 1, periodStart: new Date(+as(dia, hora) + i * 60_000), periodSeconds: 60,
        totalSamples: presenceSamples, compliantSamples: 0, unknownSamples: 0, presenceSamples, unverifiedSamples: extra.sem ?? 0,
        riskSamples: risco, withoutHelmet: risco, withoutVest: 0, withoutBoth: 0, fullPpeInRiskZone: 0, unverifiedInRiskZone: 0,
      };
    }),
  });
const ocorrencia = (dia: string, hora: string, zoneId = 'Z03') => banco.detectionEvent.create({
  data: { eventId: randomUUID(), deviceId: DEVICE, eventType: 'ZONE_INTRUSION', capturedAt: as(dia, hora), zoneId, zoneVersion: 1, xMeters: 4.2, zMeters: 5.1, helmet: 'NOT_DETECTED', vest: 'PRESENT' },
});
const mudarMeta = async (value: number | null, dia: string, hora = '10:00') =>
  banco.settingChange.create({ data: { key: 'metaRiscoMin', value, createdAt: as(dia, hora), changedById: (await banco.user.findFirstOrThrow({ where: { role: 'ADMIN' } })).id } });

describe('meta', () => {
  beforeEach(async () => {
    await observar('2026-12-23', '14:00', 60, 60); // 60 min em risco hoje
    await observar('2026-12-22', '14:00', 60, 60); // e ontem
  });
  it('sem meta definida, nada fica acima dela, por maior que seja o tempo', async () => {
    expect((await painel()).risco).toMatchObject({ valor: 3600, metaS: null, acimaDaMeta: false });
    await mudarMeta(30, '2026-12-01');
    await mudarMeta(null, '2026-12-20'); // voltou a "sem meta"
    expect((await painel()).risco).toMatchObject({ metaS: null, acimaDaMeta: false });
  });
  it('cada dia usa a meta que valia nele; mudar hoje não toca em ontem', async () => {
    await mudarMeta(90, '2026-12-10');
    await mudarMeta(45, '2026-12-23', '15:00');
    expect((await painel()).risco).toMatchObject({ metaS: 45 * 60, acimaDaMeta: true });
    expect((await painel({ periodo: 'ontem' })).risco).toMatchObject({ metaS: 90 * 60, acimaDaMeta: false });
    expect(await valorAjuste(banco, 'metaRiscoMin', '2026-12-09')).toBeNull();
  });
  it('some com filtro de zona ou de turno e em período de vários dias', async () => {
    await mudarMeta(10, '2026-12-01');
    for (const f of [{ zona: 'Z03' }, { turno: 'tarde' }, { periodo: '7d' }] as const) expect((await painel(f)).risco).toMatchObject({ metaS: null, acimaDaMeta: false });
  });
});

describe('comparação', () => {
  it('usa o mesmo horário de corte e o mesmo dia da semana', async () => {
    await observar('2026-12-23', '15:00', 30, 20);
    await observar('2026-12-16', '15:00', 60, 10); // só os 30 minutos antes das 15h30 entram
    await ocorrencia('2026-12-23', '15:10');
    await ocorrencia('2026-12-16', '15:10');
    await ocorrencia('2026-12-16', '15:40'); // depois do corte
    const p = await painel();
    expect(p.comparacao).toMatchObject({ tipo: 'semana', valida: true, de: '2026-12-16T03:00:00.000Z', ate: '2026-12-16T18:30:00.000Z' });
    expect(p.risco).toMatchObject({ valor: 600, antes: 300 });
    expect(p.ocorrencias).toEqual({ valor: 1, antes: 1, casos: 1 });
    expect(p.porHora).toEqual([{ hora: 15, riscoS: 600, antesS: 300 }]);
  });
  it('com menos de 80% do tempo observado de um lado, não compara nenhum número', async () => {
    await observar('2026-12-23', '14:00', 60, 20);
    await observar('2026-12-16', '14:00', 47, 20);
    const p = await painel();
    expect(p.comparacao.valida).toBe(false);
    expect([p.risco.antes, p.ocorrencias.antes, p.semVerificacao.antes, p.porHora[0]!.antesS, p.porZona[0]!.risco.antes]).toEqual([null, null, null, null, null]);
    await observar('2026-12-16', '14:47', 1, 20); // 48 de 60 minutos = 80%
    expect((await painel()).comparacao.valida).toBe(true);
  });
  it('a média usa só dias úteis comparáveis, até o mesmo horário, e exige três', async () => {
    await observar('2026-12-23', '15:00', 30, 30);
    for (const [dia, minutos, risco] of [['2026-12-21', 60, 10], ['2026-12-18', 60, 20], ['2026-12-20', 60, 60], ['2026-12-17', 10, 60]] as const) await observar(dia, '15:00', minutos, risco);
    expect((await painel({ comparar: 'media30' })).comparacao).toMatchObject({ dias: 2, valida: false });
    await observar('2026-12-16', '15:00', 60, 30);
    const p = await painel({ comparar: 'media30' });
    expect(p.comparacao).toMatchObject({ tipo: 'media30', de: null, dias: 3, valida: true });
    expect(p.risco.antes).toBe(600); // média de 300, 600 e 900: domingo e dia incompleto ficam fora
    expect(p.porHora[0]).toEqual({ hora: 15, riscoS: 900, antesS: 600 });
    expect(p.porZona.map((z) => z.risco.antes)).toEqual([0, 0, 600]);
  });
  it('7 dias comparam com os 7 anteriores; 30 dias, com o período de cinco semanas antes', async () => {
    await observar('2026-12-23', '10:00', 10, 6);
    await observar('2026-12-16', '10:00', 10, 12);
    expect((await painel({ periodo: '7d' })).risco).toMatchObject({ valor: 60, antes: 120 });
    await observar('2026-11-18', '10:00', 20, 3);
    expect(await painel({ periodo: '30d' })).toMatchObject({ comparacao: { tipo: 'periodo-anterior', valida: true }, risco: { valor: 180, antes: 60 } });
  });
});

it('sem mensagem da placa é "sem dado", nunca zero', async () => {
  const p = await painel();
  expect([p.observadoS, p.risco.valor, p.semVerificacao.valor, p.porHora.length]).toEqual([0, null, null, 0]);
  expect(p.porZona.every((z) => z.risco.valor === null && z.semVerificacao === null)).toBe(true);
  await observar('2026-12-23', '14:00', 5, 0, { pessoas: 0 });
  expect(await painel()).toMatchObject({ observadoS: 300, risco: { valor: 0 }, semVerificacao: { valor: null } });
});

it('filtros valem para a tela toda e os blocos somam o total', async () => {
  await observar('2026-12-23', '10:00', 10, 30);
  await observar('2026-12-23', '14:00', 10, 60);
  await observar('2026-12-23', '14:00', 10, 6, { zoneId: 'Z02', sem: 12 });
  await ocorrencia('2026-12-23', '10:01');
  await ocorrencia('2026-12-23', '14:01');
  await ocorrencia('2026-12-23', '14:02', 'Z02');
  const p = await painel();
  expect(p.risco.valor).toBe(960);
  for (const l of [p.porHora.map((h) => h.riscoS), p.porTurno.map((h) => h.riscoS), p.porZona.map((z) => z.risco.valor)]) expect(l.reduce<number>((s, v) => s + (v ?? 0), 0)).toBe(960);
  expect(p.semVerificacao).toMatchObject({ valor: 0.1 * 2 / 3, aviso: false, piorZona: { nome: 'Bancada de montagem', parcela: 0.2 } });
  expect(p.casos).toMatchObject({ paraRevisar: 3, total: 3, porZona: [{ zoneId: 'Z03', n: 2 }, { zoneId: 'Z02', n: 1 }] });
  const f = await painel({ zona: 'Z03', turno: 'tarde' });
  expect([f.risco.valor, f.ocorrencias.valor, f.casos.total, f.porZona.length, f.porHora.length]).toEqual([600, 1, 1, 1, 1]);
});

it('o mapa de hoje usa as posições em risco; o de ontem, o lugar das ocorrências', async () => {
  const s = (seg: number, risk: boolean | null, zoneId = 'Z03') => ({ deviceId: DEVICE, trackRef: 't-1', capturedAt: new Date(+as('2026-12-23', '14:00') + seg * 1000), xMeters: 4.2, zMeters: 5.1, helmet: 'PRESENT' as const, vest: 'PRESENT' as const, zoneId, risk });
  await banco.trackSample.createMany({ data: [s(0, true), s(0.5, true), s(1, true), s(2, false), s(3, null), s(4, true, 'Z02')] });
  await ocorrencia('2026-12-22', '14:00');
  expect((await painel()).mapa).toMatchObject({ base: 'risco', total: 3, celulas: [{ i: 8, k: 10, valor: 3 }] });
  expect((await painel({ zona: 'Z03' })).mapa.total).toBe(2);
  expect((await painel({ turno: 'manha' })).mapa.total).toBe(0);
  expect((await painel({ periodo: 'ontem' })).mapa).toMatchObject({ base: 'eventos', total: 1 });
});

it('tratativas: abertas e vencidas para quem trata; o operador não recebe', async () => {
  const e = await ocorrencia('2026-12-22', '14:00');
  await banco.incident.create({ data: { firstEventId: e.eventId, title: 'Aviso na entrada', severity: 'HIGH', status: 'IN_PROGRESS', dueAt: as('2026-12-22', '23:59') } });
  expect((await painel()).tratativas).toMatchObject({ abertas: 1, vencidas: 1, itens: [{ title: 'Aviso na entrada', vencida: true, zona: { id: 'Z03' } }] });
  expect((await painel({ zona: 'Z01' })).tratativas).toMatchObject({ abertas: 0 });
  expect((await painel({}, false)).tratativas).toBeNull();
  expect(((await (await entrar('OPERADOR')).get(`${P}/painel`).expect(200)).body as Painel).tratativas).toBeNull();
  await request(app).get(`${P}/painel`).expect(401);
  await (await entrar('OPERADOR')).get(`${P}/painel?periodo=ano`).expect(400);
});

describe('ajustes', () => {
  const ler = async (papel: 'ADMIN' | 'TECNICO' | 'OPERADOR' = 'ADMIN') => (await (await entrar(papel)).get(`${P}/ajustes`).expect(200)).body as Ajustes;

  it('começam nos padrões, e cada papel só muda o que pode', async () => {
    const a = await ler('TECNICO');
    expect(Object.fromEntries(Object.entries(a).map(([k, v]) => [k, [v.valor, v.podeMudar]]))).toEqual({
      metaRiscoMin: [null, true], verificacaoBaixaPct: [10, true], prazoTratativaDias: [5, true], agruparMin: [5, false],
    });
    const [adm, tec, op] = [await entrar('ADMIN'), await entrar('TECNICO'), await entrar('OPERADOR')];
    for (const chave of Object.keys(AJUSTES)) await por(op, `/ajustes/${chave}`, { valor: 7 }).expect(403);
    await por(tec, '/ajustes/agruparMin', { valor: 7 }).expect(403);
    await por(tec, '/ajustes/metaRiscoMin', { valor: 45 }).expect(204);
    await por(adm, '/ajustes/agruparMin', { valor: 7 }).expect(204);
    expect((await ler()).metaRiscoMin).toMatchObject({ valor: 45, padrao: null, historico: [{ valor: 45, por: 'Técnico de segurança do trabalho (demo)' }] });
  });
  it('respeitam os limites e guardam o valor antigo e o novo na auditoria', async () => {
    const adm = await entrar('ADMIN');
    for (const valor of [0, 481, 2.5, '5']) await por(adm, '/ajustes/metaRiscoMin', { valor }).expect(400);
    await por(adm, '/ajustes/inventado', { valor: 5 }).expect(404);
    for (const valor of [45, 45, 60, null]) await por(adm, '/ajustes/metaRiscoMin', { valor }).expect(204);
    const auditoria = await banco.auditLog.findMany({ where: { action: 'SETTING_UPDATE' }, orderBy: { id: 'asc' } });
    // O segundo 45 não mudou nada e não gerou registro.
    expect(auditoria.map((x) => [x.entityId, x.metadata])).toEqual([
      ['metaRiscoMin', { de: null, para: 45, voltouAoPadrao: false }], ['metaRiscoMin', { de: 45, para: 60, voltouAoPadrao: false }], ['metaRiscoMin', { de: 60, para: null, voltouAoPadrao: true }],
    ]);
    expect((await ler()).metaRiscoMin.valor).toBeNull();
  });
  it('a prévia do agrupamento mostra o efeito sem gravar', async () => {
    const agora = Date.now();
    // Perto da meia-noite os registros cairiam em dois dias; o teste usa os últimos minutos do dia que estiver correndo.
    await banco.detectionEvent.createMany({ data: [0, 3, 10].map((m) => ({ eventId: randomUUID(), deviceId: DEVICE, eventType: 'ZONE_INTRUSION' as const, capturedAt: new Date(agora - m * 60_000 - 1000), zoneId: 'Z03', zoneVersion: 1 })) });
    const { body } = await (await entrar('OPERADOR')).get(`${P}/ajustes/agrupamento/previa?minutos=8`).expect(200);
    if (body.registros === 3) expect(body).toEqual({ minutos: 8, registros: 3, casos: 1, casosAgora: 2 });
    expect(await banco.settingChange.count()).toBe(0);
    await (await entrar('ADMIN')).get(`${P}/ajustes/agrupamento/previa?minutos=31`).expect(400);
  });
});

it('preferências são de cada pessoa e começam no padrão', async () => {
  const [op, adm] = [await entrar('OPERADOR'), await entrar('ADMIN')];
  const ler = async (a: typeof op) => (await a.get(`${P}/preferencias`).expect(200)).body;
  expect(await ler(op)).toEqual({ tema: 'claro', blocos: ['casos', 'mapa', 'hora', 'zonas', 'tratativas'] });
  await por(op, '/preferencias', { tema: 'escuro' }).expect(200);
  await por(op, '/preferencias', { blocos: ['mapa', 'casos'] }).expect(200);
  expect(await ler(op)).toEqual({ tema: 'escuro', blocos: ['mapa', 'casos'] });
  expect((await ler(adm)).tema).toBe('claro');
  for (const ruim of [{}, { tema: 'azul' }, { blocos: ['numeros'] }, { blocos: ['mapa', 'mapa'] }]) await por(op, '/preferencias', ruim).expect(400);
});

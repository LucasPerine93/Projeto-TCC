import type { ConfigBorda, Gemeo, MapaCalor, MensagemTempoReal, Planta, Replay, VersaoZona, ZonaPlanta } from '@sst/contracts';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { exigir } from '../src/ambiente.ts';
import { aplicarRetencao } from '../src/portal/gemeo.ts';
import { Barramento } from '../src/tempo-real/barramento.ts';
import { banco, bancoLimpo, criarAppTeste } from './auxiliar.ts';

const ORIGEM = 'http://localhost:5173';
const DISPOSITIVO = exigir('SEED_DEVICE_ID');
const TOKEN = exigir('SEED_DEVICE_TOKEN');
const credencial = (papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') => ({ email: exigir(`SEED_${papel}_EMAIL`), senha: exigir(`SEED_${papel}_PASSWORD`) });

let barramento: Barramento;
let app: ReturnType<typeof criarAppTeste>;
beforeEach(async () => {
  await bancoLimpo();
  barramento = new Barramento();
  app = criarAppTeste({ origens: [ORIGEM], barramento });
});

async function entrar(papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') {
  const agente = request.agent(app);
  await agente.post('/api/v1/auth/login').set('Origin', ORIGEM).send(credencial(papel)).expect(200);
  return agente;
}
const configDaBorda = async () => (await request(app).get('/api/v1/edge/config').set('Authorization', `Bearer ${TOKEN}`).expect(200)).body as ConfigBorda;
const quadrado = (x: number, z: number, l: number) => [{ x, z }, { x: x + l, z }, { x: x + l, z: z + l }, { x, z: z + l }];
const NOVA = { name: 'Prensa', severity: 'HIGH', restricted: true, requiredEpi: ['HELMET'], polygonXZ: quadrado(4, 0.5, 1.5) };

describe('editor de zonas', () => {
  it('técnico cria e edita; cada gravação vira versão imutável e chega à borda pelo /edge/config', async () => {
    const mensagens: MensagemTempoReal[] = [];
    barramento.assinar((m) => mensagens.push(m));
    const tecnico = await entrar('TECNICO');
    const antes = await configDaBorda();

    const criada = (await tecnico.post('/api/v1/portal/zonas').set('Origin', ORIGEM).send(NOVA).expect(201)).body as ZonaPlanta;
    expect(criada).toMatchObject({ id: 'Z04', version: 1, active: true, requiredEpi: ['HELMET'], restricted: true });
    const depois = await configDaBorda();
    expect(depois.configVersion).not.toBe(antes.configVersion);
    expect(depois.zones.find((z) => z.zoneId === 'Z04')).toMatchObject({ version: 1, requiredEpi: ['HELMET'], restricted: true });

    const editada = (await tecnico.put('/api/v1/portal/zonas/Z02').set('Origin', ORIGEM)
      .send({ name: 'Bancada de montagem', severity: 'HIGH', restricted: false, requiredEpi: ['VEST'], polygonXZ: quadrado(0.25, 3, 2.5), versaoBase: 1 })
      .expect(200)).body as ZonaPlanta;
    expect(editada).toMatchObject({ version: 2, severity: 'HIGH', requiredEpi: ['VEST'] });
    const z02 = (await configDaBorda()).zones.find((z) => z.zoneId === 'Z02')!;
    expect(z02).toMatchObject({ version: 2, requiredEpi: ['VEST'], polygonXZ: quadrado(0.25, 3, 2.5) });

    // A versão 1 continua intacta, com as regras dela: eventos antigos são lidos com a regra da época.
    const versoes = (await tecnico.get('/api/v1/portal/zonas/Z02/versoes').expect(200)).body as VersaoZona[];
    expect(versoes.map((v) => [v.version, v.requiredEpi])).toEqual([[2, ['VEST']], [1, ['HELMET', 'VEST']]]);
    expect(versoes[0]!.createdBy?.name).toBe('Técnico de segurança do trabalho (demo)');

    expect((await banco.auditLog.findMany({ where: { entity: 'Zone' }, orderBy: { id: 'asc' } })).map((a) => [a.action, a.entityId]))
      .toEqual([['ZONE_CREATE', 'Z04'], ['ZONE_UPDATE', 'Z02']]);
    expect(mensagens.filter((m) => m.tipo === 'zona').map((m) => (m.dados as ZonaPlanta).id)).toEqual(['Z04', 'Z02']);
  });

  it('versão desatualizada recebe 409 e não grava nada', async () => {
    const tecnico = await entrar('TECNICO');
    const pedido = { ...NOVA, name: 'Circulação', severity: 'LOW', restricted: false, requiredEpi: ['VEST'], polygonXZ: quadrado(0.25, 0.25, 2) };
    await tecnico.put('/api/v1/portal/zonas/Z01').set('Origin', ORIGEM).send({ ...pedido, versaoBase: 1 }).expect(200);
    const r = await tecnico.put('/api/v1/portal/zonas/Z01').set('Origin', ORIGEM).send({ ...pedido, name: 'Outra', versaoBase: 1 }).expect(409);
    expect(r.body).toEqual({ error: 'ZONE_VERSION_CONFLICT', detail: { versaoAtual: 2 } });
    expect(await banco.zoneVersion.count({ where: { zoneId: 'Z01' } })).toBe(2);
  });

  it('recusa polígono inválido, fora do piso e zona inexistente', async () => {
    const tecnico = await entrar('TECNICO');
    const gravata = [{ x: 0, z: 0 }, { x: 2, z: 2 }, { x: 2, z: 0 }, { x: 0, z: 2 }];
    expect((await tecnico.post('/api/v1/portal/zonas').set('Origin', ORIGEM).send({ ...NOVA, polygonXZ: gravata }).expect(400)).body.error).toBe('SCHEMA_INVALID');
    expect((await tecnico.post('/api/v1/portal/zonas').set('Origin', ORIGEM).send({ ...NOVA, polygonXZ: quadrado(5, 7, 2) }).expect(422)).body.error).toBe('ZONE_OUT_OF_FLOOR');
    await tecnico.put('/api/v1/portal/zonas/Z99').set('Origin', ORIGEM).send({ ...NOVA, versaoBase: 1 }).expect(404);
    await tecnico.put('/api/v1/portal/zonas/..%2F').set('Origin', ORIGEM).send({ ...NOVA, versaoBase: 1 }).expect(404);
    expect(await banco.zone.count()).toBe(3);
  });

  it('desativar tira a zona da configuração da borda sem apagar o histórico', async () => {
    const tecnico = await entrar('TECNICO');
    await tecnico.patch('/api/v1/portal/zonas/Z03').set('Origin', ORIGEM).send({ active: false, versaoBase: 1 }).expect(200);
    expect((await configDaBorda()).zones.map((z) => z.zoneId)).toEqual(['Z01', 'Z02']);
    expect(await banco.zoneVersion.count({ where: { zoneId: 'Z03' } })).toBe(1);
    await tecnico.patch('/api/v1/portal/zonas/Z03').set('Origin', ORIGEM).send({ active: true, versaoBase: 1 }).expect(200);
    expect((await configDaBorda()).zones).toHaveLength(3);
    expect((await banco.auditLog.findMany({ where: { entity: 'Zone' }, orderBy: { id: 'asc' } })).map((a) => a.action)).toEqual(['ZONE_DEACTIVATE', 'ZONE_ACTIVATE']);
  });

  it('operador vê as zonas, mas não edita nem lê o histórico', async () => {
    const operador = await entrar('OPERADOR');
    expect(((await operador.get('/api/v1/portal/zonas').expect(200)).body as ZonaPlanta[]).map((z) => z.id)).toEqual(['Z01', 'Z02', 'Z03']);
    await operador.post('/api/v1/portal/zonas').set('Origin', ORIGEM).send(NOVA).expect(403);
    await operador.put('/api/v1/portal/zonas/Z01').set('Origin', ORIGEM).send({ ...NOVA, versaoBase: 1 }).expect(403);
    await operador.get('/api/v1/portal/zonas/Z01/versoes').expect(403);
    expect(await banco.zone.count()).toBe(3);
  });
});

describe('gêmeo ao vivo', () => {
  const amostras = (instante: Date, n = 2) => Array.from({ length: n }, (_, i) => ({
    trackRef: `t-${i}`, capturedAt: instante.toISOString(), position: { x: 1 + i, z: 4 }, ppe: { helmet: 'PRESENT', vest: 'UNKNOWN' }, zoneId: 'Z02',
  }));

  it('posições gravadas são publicadas sem identidade', async () => {
    const mensagens: MensagemTempoReal[] = [];
    barramento.assinar((m) => mensagens.push(m));
    await request(app).post('/api/v1/edge/tracks').set('Authorization', `Bearer ${TOKEN}`).send({ deviceId: DISPOSITIVO, samples: amostras(new Date()) }).expect(200);
    const rastro = mensagens.find((m) => m.tipo === 'rastro');
    expect(rastro?.dados).toMatchObject({ deviceId: DISPOSITIVO, simulado: true });
    expect(Object.keys((rastro!.dados as { amostras: object[] }).amostras[0]!).sort()).toEqual(['capturedAt', 'helmet', 'trackRef', 'vest', 'x', 'z', 'zoneId']);
  });

  it('abre com planta, pose da câmera, ocorrências ainda abertas e as posições recentes', async () => {
    const agora = Date.now();
    const evento = (eventId: string, eventType: 'PPE_MISSING' | 'EVENT_RESOLVED', relatedEventId: string | null = null) => ({
      eventId, deviceId: DISPOSITIVO, eventType, capturedAt: new Date(agora - 60_000), zoneId: 'Z02', zoneVersion: 1, xMeters: 1, zMeters: 4, relatedEventId,
    });
    const aberto = '00000000-0000-4000-8000-000000000001';
    const resolvido = '00000000-0000-4000-8000-000000000002';
    await banco.detectionEvent.createMany({ data: [evento(aberto, 'PPE_MISSING'), evento(resolvido, 'PPE_MISSING'), evento('00000000-0000-4000-8000-000000000003', 'EVENT_RESOLVED', resolvido)] });
    await request(app).post('/api/v1/edge/tracks').set('Authorization', `Bearer ${TOKEN}`).send({ deviceId: DISPOSITIVO, samples: amostras(new Date(agora - 2000)) }).expect(200);
    await request(app).post('/api/v1/edge/tracks').set('Authorization', `Bearer ${TOKEN}`).send({ deviceId: DISPOSITIVO, samples: amostras(new Date(agora - 60_000)) }).expect(200);

    const g = (await (await entrar('OPERADOR')).get('/api/v1/portal/gemeo').expect(200)).body as Gemeo;
    expect(g.abertos.map((e) => e.eventId)).toEqual([aberto]);
    expect(g.rastros).toEqual([expect.objectContaining({ deviceId: DISPOSITIVO, simulado: true, amostras: expect.any(Array) })]);
    expect(g.rastros[0]!.amostras).toHaveLength(2);
    expect(g.simulado).toBe(true);
    expect(g.planta.camera).toMatchObject({ position: { x: 3, y: 3.2, z: 10.4 }, fovDeg: 58 });
    expect(g.planta.camera!.aspect).toBeCloseTo(640 / 480);
    expect(g.planta.zonas.find((z) => z.id === 'Z02')!.requiredEpi).toEqual(['HELMET', 'VEST']);
    expect((await (await entrar('OPERADOR')).get('/api/v1/portal/planta').expect(200)).body as Planta).toEqual(g.planta);
  });

  it('retenção apaga só posições com mais de 24 h', async () => {
    const agora = Date.now();
    await request(app).post('/api/v1/edge/tracks').set('Authorization', `Bearer ${TOKEN}`).send({ deviceId: DISPOSITIVO, samples: [...amostras(new Date(agora - 25 * 3_600_000), 1), ...amostras(new Date(agora - 3_600_000), 1)] }).expect(200);
    expect(await aplicarRetencao(banco, agora)).toBe(1);
    expect(await banco.trackSample.count()).toBe(1);
  });
});

describe('mapa de calor', () => {
  it('eventos contam só ocorrências, por célula de 0,5 m; a borda do piso cai na última célula', async () => {
    const t = new Date(Date.now() - 3_600_000);
    const base = { deviceId: DISPOSITIVO, capturedAt: t, zoneId: 'Z02', zoneVersion: 1 };
    let n = 0;
    const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    await banco.detectionEvent.createMany({
      data: [
        { ...base, eventId: id(), eventType: 'PPE_MISSING', xMeters: 0.1, zMeters: 0.1 },
        { ...base, eventId: id(), eventType: 'INDETERMINATE', xMeters: 0.49, zMeters: 0.4 },
        { ...base, eventId: id(), eventType: 'ZONE_INTRUSION', xMeters: 6, zMeters: 8 },
        { ...base, eventId: id(), eventType: 'EVENT_RESOLVED', xMeters: 0.1, zMeters: 0.1 },
        { ...base, eventId: id(), eventType: 'PPE_MISSING', xMeters: null, zMeters: null },
      ],
    });
    const m = (await (await entrar('OPERADOR')).get('/api/v1/portal/calor').query({ base: 'eventos' }).expect(200)).body as MapaCalor;
    expect(m.celulas).toEqual([{ i: 0, k: 0, valor: 2 }, { i: 11, k: 15, valor: 1 }]);
    expect(m).toMatchObject({ total: 3, maximo: 2, celulaM: 0.5, simulado: true, alemDaRetencao: false });
  });

  it('permanência conta segundos distintos de presença; período além da retenção é avisado', async () => {
    const t0 = Date.now() - 600_000;
    const s = (ms: number, trackRef: string, x: number) => ({ deviceId: DISPOSITIVO, trackRef, capturedAt: new Date(t0 + ms), xMeters: x, zMeters: 1, helmet: 'PRESENT' as const, vest: 'PRESENT' as const });
    // Duas amostras no mesmo segundo contam uma vez; outro rastro no mesmo segundo conta de novo.
    await banco.trackSample.createMany({ data: [s(0, 'a', 1.1), s(400, 'a', 1.2), s(1000, 'a', 1.2), s(0, 'b', 1.3), s(0, 'c', 3.1)] });
    const agente = await entrar('OPERADOR');
    const m = (await agente.get('/api/v1/portal/calor').query({ base: 'permanencia' }).expect(200)).body as MapaCalor;
    expect(m.celulas).toEqual([{ i: 2, k: 2, valor: 3 }, { i: 6, k: 2, valor: 1 }]);
    const longo = (await agente.get('/api/v1/portal/calor').query({ base: 'permanencia', de: new Date(Date.now() - 48 * 3_600_000).toISOString() }).expect(200)).body as MapaCalor;
    expect(longo.alemDaRetencao).toBe(true);
  });
});

describe('replay', () => {
  it('técnico recebe trilhas compactas e eventos do intervalo; a abertura vai para a auditoria', async () => {
    const de = new Date(Date.now() - 300_000);
    const s = (ms: number, trackRef: string) => ({ deviceId: DISPOSITIVO, trackRef, capturedAt: new Date(de.getTime() + ms), xMeters: 1, zMeters: 2, helmet: 'NOT_DETECTED' as const, vest: 'UNKNOWN' as const });
    await banco.trackSample.createMany({ data: [s(1000, 'a'), s(0, 'a'), s(500, 'b'), s(400_000, 'c')] });
    const ate = new Date(de.getTime() + 60_000);
    const r = (await (await entrar('TECNICO')).get('/api/v1/portal/replay').query({ de: de.toISOString(), ate: ate.toISOString() }).expect(200)).body as Replay;
    expect(r.trilhas).toEqual([{ trackRef: 'a', pontos: [[0, 1, 2, 'N', 'U'], [1000, 1, 2, 'N', 'U']] }, { trackRef: 'b', pontos: [[500, 1, 2, 'N', 'U']] }]);
    expect(r.simulado).toBe(true);
    expect(await banco.auditLog.count({ where: { action: 'REPLAY_VIEW' } })).toBe(1);
  });

  it('operador recebe 403 e intervalo acima de 30 min é recusado', async () => {
    const de = new Date(Date.now() - 3_600_000);
    const q = { de: de.toISOString(), ate: new Date(de.getTime() + 60_000).toISOString() };
    await (await entrar('OPERADOR')).get('/api/v1/portal/replay').query(q).expect(403);
    const longo = { de: q.de, ate: new Date(de.getTime() + 31 * 60_000).toISOString() };
    expect((await (await entrar('TECNICO')).get('/api/v1/portal/replay').query(longo).expect(400)).body.error).toBe('PERIOD_INVALID');
  });
});

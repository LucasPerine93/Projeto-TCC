import { randomUUID } from 'node:crypto';
import { RespostaLote, type EventoBorda } from '@sst/contracts';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { exigir } from '../src/ambiente.ts';
import { hashToken } from '../src/cripto.ts';
import { banco, bancoLimpo, criarAppTeste } from './auxiliar.ts';

const DEVICE = exigir('SEED_DEVICE_ID');
const TOKEN = exigir('SEED_DEVICE_TOKEN');
const app = criarAppTeste();
const URL = '/api/v1/edge/events/batch';

function evento(extra: Partial<EventoBorda> = {}): EventoBorda {
  return {
    eventId: randomUUID(), eventType: 'PPE_MISSING', capturedAt: new Date().toISOString(),
    zoneId: 'Z02', zoneVersion: 1, homographyVersion: 1, modelVersion: 'ei-model-1127250-2',
    position: { x: 1.2, z: 4.5 }, ppe: { helmet: 'NOT_DETECTED', vest: 'PRESENT' },
    confidence: { person: 0.94, helmet: null, vest: 0.88 }, ...extra,
  };
}
const lote = (events: unknown[], deviceId = DEVICE) => ({ deviceId, batchId: randomUUID(), events });
const enviar = (corpo: unknown, token = TOKEN) => request(app).post(URL).set('Authorization', `Bearer ${token}`).send(corpo as object);
const linhas = () => banco.detectionEvent.count();

beforeEach(bancoLimpo);

describe('POST /edge/events/batch', () => {
  it('lote válido: aceita todos e grava exatamente o que chegou', async () => {
    const eventos = [evento(), evento({ eventType: 'ZONE_INTRUSION', zoneId: 'Z03', trackRef: 't-7', evidenceSha256: 'a'.repeat(64) })];
    const r = await enviar(lote(eventos));
    expect(r.status).toBe(200);
    const corpo = RespostaLote.parse(r.body);
    expect(corpo.acceptedEventIds.sort()).toEqual(eventos.map((e) => e.eventId).sort());
    expect([corpo.duplicateEventIds, corpo.rejectedEvents]).toEqual([[], []]);
    const salvo = await banco.detectionEvent.findUniqueOrThrow({ where: { eventId: eventos[1]!.eventId } });
    expect(salvo).toMatchObject({ zoneId: 'Z03', zoneVersion: 1, xMeters: 1.2, zMeters: 4.5, helmet: 'NOT_DETECTED', trackRef: 't-7', deviceId: DEVICE });
    expect(salvo.capturedAt.toISOString()).toBe(eventos[1]!.capturedAt);
  });

  it('fim sem posição é aceito e gravado sem posição; com posição também; ocorrência sem posição é recusada', async () => {
    const [entrada, perdida] = [evento(), evento({ eventType: 'ZONE_INTRUSION', zoneId: 'Z03', position: null })];
    const fim = evento({ eventType: 'EVENT_RESOLVED', relatedEventId: entrada.eventId, position: null });
    const fimComLugar = evento({ eventType: 'EVENT_RESOLVED', relatedEventId: entrada.eventId });
    const { body } = await enviar(lote([entrada, fim, fimComLugar, perdida]));
    expect(body.acceptedEventIds.sort()).toEqual([entrada, fim, fimComLugar].map((e) => e.eventId).sort());
    expect(body.rejectedEvents).toMatchObject([{ eventId: perdida.eventId, reason: 'SCHEMA_INVALID', retryable: false }]);
    const lugar = async (e: EventoBorda) => banco.detectionEvent.findUniqueOrThrow({ where: { eventId: e.eventId }, select: { xMeters: true, zMeters: true } });
    expect([await lugar(fim), await lugar(fimComLugar)]).toEqual([{ xMeters: null, zMeters: null }, { xMeters: 1.2, zMeters: 4.5 }]);
  });

  it('duplicata: reenviar o mesmo lote não cria linha e responde como duplicado', async () => {
    const corpo = lote([evento(), evento()]);
    await enviar(corpo);
    const r = await enviar({ ...corpo, batchId: randomUUID() });
    expect(r.body.acceptedEventIds).toEqual([]);
    expect(r.body.duplicateEventIds).toHaveLength(2);
    expect(await linhas()).toBe(2);
  });

  it('F5: o mesmo eventId enviado várias vezes, inclusive repetido dentro do lote, gera uma linha', async () => {
    const e = evento();
    const r = await enviar(lote([e, e, e]));
    expect([r.body.acceptedEventIds, r.body.duplicateEventIds]).toEqual([[e.eventId], [e.eventId]]);
    await Promise.all([enviar(lote([e])), enviar(lote([e])), enviar(lote([e]))]);
    expect(await linhas()).toBe(1);
  });

  it('F6: lote parcialmente rejeitado confirma só o válido', async () => {
    const valido = evento();
    const semSchema = { ...evento(), ppe: { helmet: true, vest: false } };
    const zonaVelha = evento({ zoneVersion: 99 });
    const r = await enviar(lote([valido, semSchema, { lixo: 1 }, zonaVelha]));
    expect(r.status).toBe(200);
    expect(r.body.acceptedEventIds).toEqual([valido.eventId]);
    expect(r.body.rejectedEvents).toEqual(expect.arrayContaining([
      { eventId: semSchema.eventId, index: 1, reason: 'SCHEMA_INVALID', retryable: false },
      { eventId: null, index: 2, reason: 'SCHEMA_INVALID', retryable: false },
      { eventId: zonaVelha.eventId, reason: 'ZONE_UNKNOWN', retryable: false },
    ]));
    expect(await linhas()).toBe(1);
  });

  it('mesmo eventId de outra placa é conflito, não duplicata', async () => {
    const outra = await banco.device.findUniqueOrThrow({ where: { id: DEVICE } });
    await banco.device.create({ data: { id: 'uno-q-002', siteId: outra.siteId, areaId: outra.areaId, name: 'outra', tokenHash: hashToken('token-2') } });
    const e = evento();
    await enviar(lote([e], 'uno-q-002'), 'token-2');
    const r = await enviar(lote([e]));
    expect(r.body.rejectedEvents).toEqual([{ eventId: e.eventId, reason: 'EVENT_ID_CONFLICT', retryable: false }]);
    expect(r.body.duplicateEventIds).toEqual([]);
    expect(await linhas()).toBe(1);
  });

  it.each([
    ['sem cabeçalho', undefined],
    ['token inválido', 'Bearer token-errado'],
    ['esquema errado', `Basic ${TOKEN}`],
  ])('token: %s → 401 e nada gravado', async (_n, cabecalho) => {
    const req = request(app).post(URL);
    if (cabecalho) req.set('Authorization', cabecalho);
    const r = await req.send(lote([evento()]));
    expect([r.status, r.body.error]).toEqual([401, 'DEVICE_UNAUTHORIZED']);
    expect(await linhas()).toBe(0);
  });

  it('dispositivo desativado → 401', async () => {
    await banco.device.update({ where: { id: DEVICE }, data: { active: false } });
    expect((await enviar(lote([evento()]))).status).toBe(401);
  });

  it('token de uma placa não envia em nome de outra → 403', async () => {
    const r = await enviar(lote([evento()], 'uno-q-999'));
    expect([r.status, r.body.error]).toEqual([403, 'DEVICE_MISMATCH']);
  });

  it('mais de 100 eventos → 413 e nada gravado', async () => {
    const r = await enviar(lote(Array.from({ length: 101 }, () => evento())));
    expect([r.status, r.body.error]).toEqual([413, 'BATCH_TOO_LARGE']);
    expect(await linhas()).toBe(0);
  });

  it('corpo acima de 256 KB → 413 e nada gravado', async () => {
    const grande = Array.from({ length: 60 }, () => ({ ...evento(), modelVersion: 'x'.repeat(5000) }));
    const r = await enviar(lote(grande));
    expect([r.status, r.body.error]).toEqual([413, 'PAYLOAD_TOO_LARGE']);
    expect(await linhas()).toBe(0);
  });

  it('JSON malformado → 400; envelope inválido → 400 SCHEMA_INVALID', async () => {
    const r = await request(app).post(URL).set('Authorization', `Bearer ${TOKEN}`).set('Content-Type', 'application/json').send('{"deviceId":');
    expect([r.status, r.body.error]).toEqual([400, 'INVALID_JSON']);
    expect((await enviar({ deviceId: DEVICE, events: [] })).body.error).toBe('SCHEMA_INVALID');
  });

  it('o lote marca a placa como vista agora', async () => {
    await enviar(lote([evento()]));
    const d = await banco.device.findUniqueOrThrow({ where: { id: DEVICE } });
    expect(Date.now() - d.lastSeenAt!.getTime()).toBeLessThan(5000);
  });

  it('excesso de requisições → 429', async () => {
    const limitado = criarAppTeste({ borda: { limitePorMinuto: 2 } });
    const status = [];
    for (let i = 0; i < 3; i++) status.push((await request(limitado).post('/api/v1/edge/heartbeat').set('Authorization', `Bearer ${TOKEN}`).send({ deviceId: DEVICE, sentAt: new Date().toISOString() })).status);
    expect(status).toEqual([200, 200, 429]);
  });
});

describe('demais rotas da borda', () => {
  const agora = '2026-12-21T10:00:00.000Z';
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${TOKEN}`);

  it('telemetria é gravada e o reenvio não duplica', async () => {
    const t = { deviceId: DEVICE, capturedAt: agora, cpuPct: 41.5, tempC: null, ramUsedGiB: 1.2, diskFreeGiB: 20, fps: null, outboxPending: 3 };
    expect((await auth(request(app).post('/api/v1/edge/telemetry')).send(t)).body).toEqual({ stored: true, duplicate: false });
    expect((await auth(request(app).post('/api/v1/edge/telemetry')).send(t)).body).toEqual({ stored: false, duplicate: true });
    expect(await banco.deviceMetric.count()).toBe(1);
    expect((await auth(request(app).post('/api/v1/edge/telemetry')).send({ ...t, cpuPct: 140 })).status).toBe(400);
  });

  it('heartbeat atualiza versões e devolve a hora do servidor', async () => {
    const r = await auth(request(app).post('/api/v1/edge/heartbeat')).send({ deviceId: DEVICE, sentAt: agora, firmwareVersion: 'fw-1.2' });
    expect(r.status).toBe(200);
    expect(Date.parse(r.body.serverTime)).not.toBeNaN();
    expect((await banco.device.findUniqueOrThrow({ where: { id: DEVICE } })).firmwareVersion).toBe('fw-1.2');
  });

  it('config devolve zonas vigentes com regras e muda de versão quando a zona muda', async () => {
    const r1 = await auth(request(app).get('/api/v1/edge/config'));
    expect(r1.status).toBe(200);
    expect(r1.body.zones.map((z: { zoneId: string; requiredEpi: string[] }) => [z.zoneId, z.requiredEpi])).toEqual([
      ['Z01', ['VEST']], ['Z02', ['HELMET', 'VEST']], ['Z03', ['HELMET', 'VEST']],
    ]);
    expect(r1.body).toMatchObject({ floor: { widthM: 6, lengthM: 8 }, homographyVersion: 1 });
    const z = await banco.zone.findUniqueOrThrow({ where: { id: 'Z01' } });
    await banco.zoneVersion.create({ data: { zoneId: 'Z01', version: 2, name: z.name, polygonXZ: z.polygonXZ!, severity: 'HIGH', restricted: false } });
    await banco.zone.update({ where: { id: 'Z01' }, data: { version: 2, severity: 'HIGH' } });
    const r2 = await auth(request(app).get('/api/v1/edge/config'));
    expect(r2.body.configVersion).not.toBe(r1.body.configVersion);
    expect(r2.body.zones[0]).toMatchObject({ zoneId: 'Z01', version: 2, severity: 'HIGH', requiredEpi: [] });
    expect((await request(app).get('/api/v1/edge/config')).status).toBe(401);
  });

  it('observações: idempotentes por janela e recusadas inteiras se a zona não existir', async () => {
    const o = { zoneId: 'Z02', zoneVersion: 1, periodStart: agora, periodSeconds: 60, totalSamples: 120, compliantSamples: 90, unknownSamples: 10 };
    const url = '/api/v1/edge/observations';
    await auth(request(app).post(url)).send({ deviceId: DEVICE, observations: [o] });
    await auth(request(app).post(url)).send({ deviceId: DEVICE, observations: [o] });
    expect(await banco.observationAggregate.count()).toBe(1);
    const r = await auth(request(app).post(url)).send({ deviceId: DEVICE, observations: [{ ...o, periodStart: '2026-12-21T10:01:00Z' }, { ...o, zoneId: 'Z09' }] });
    expect([r.status, r.body]).toEqual([422, { error: 'ZONE_UNKNOWN', detail: ['Z09@1'] }]);
    expect(await banco.observationAggregate.count()).toBe(1);
  });

  it('rastros: gravados sem duplicar', async () => {
    const s = { trackRef: 't-1', capturedAt: agora, position: { x: 1, z: 2 }, ppe: { helmet: 'UNKNOWN', vest: 'PRESENT' }, zoneId: null };
    const r = await auth(request(app).post('/api/v1/edge/tracks')).send({ deviceId: DEVICE, samples: [s, s] });
    expect(r.body).toEqual({ stored: 1, duplicate: 1 });
  });
});

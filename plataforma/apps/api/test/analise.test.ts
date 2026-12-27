import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { exigir } from '../src/ambiente.ts';
import { historicoDaZona } from '../src/portal/analise.ts';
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

/** Quarta-feira, 23/12/2026, 18h em São Paulo. */
const AGORA = new Date('2026-12-23T18:00:00-03:00');
const as = (dia: string, hora = '06:00') => new Date(`${dia}T${hora}:00-03:00`);
/** `horas` de observação a partir das 6h, com `risco` segundos em risco em cada minuto da primeira hora. */
const observar = (dia: string, horas: number, risco = 0, { zoneId = 'Z03', hora = '06:00' } = {}) =>
  banco.observationAggregate.createMany({
    data: Array.from({ length: horas * 60 }, (_, i) => {
      const r = i < 60 ? risco : 0;
      return {
        deviceId: DEVICE, zoneId, zoneVersion: 1, periodStart: new Date(+as(dia, hora) + i * 60_000), periodSeconds: 60,
        totalSamples: 60, compliantSamples: 0, unknownSamples: 0, presenceSamples: 60, unverifiedSamples: 0,
        riskSamples: r, withoutHelmet: r, withoutVest: 0, withoutBoth: 0, fullPpeInRiskZone: 0, unverifiedInRiskZone: 0,
      };
    }),
  });
async function acaoConcluida(em: Date, description = 'Fita no piso', zoneId = 'Z03') {
  const e = await banco.detectionEvent.create({ data: { eventId: randomUUID(), deviceId: DEVICE, eventType: 'ZONE_INTRUSION', capturedAt: new Date(+em - 86_400_000), zoneId, zoneVersion: 1, helmet: 'NOT_DETECTED', vest: 'PRESENT' } });
  const ownerId = (await banco.user.findFirstOrThrow({ where: { role: 'TECNICO_SST' } })).id;
  const i = await banco.incident.create({ data: { title: 'x', severity: 'HIGH', firstEventId: e.eventId } });
  return banco.correctiveAction.create({ data: { incidentId: i.id, kind: 'OTHER', description, ownerId, status: 'DONE', completedAt: em } });
}

describe('histórico da zona na tela do caso', () => {
  it('traz 14 dias úteis, separa zero de sem dado e marca o dia incompleto', async () => {
    await observar('2026-12-23', 12, 30);
    await observar('2026-12-22', 12);
    await observar('2026-12-21', 8, 10); // 8 de 12 h: 67%
    await observar('2026-12-19', 12, 60); // sábado não entra
    await observar('2026-12-18', 6, 5, { hora: '18:00' }); // só fora do turno: não conta como dia observado
    const h = await historicoDaZona(banco, 'Z03', true, AGORA);
    expect(h.dias).toHaveLength(14);
    expect([h.dias[0]!.dia, h.dias.at(-1)!.dia]).toEqual(['2026-12-04', '2026-12-23']);
    expect(h.dias.slice(-5)).toEqual([
      { dia: '2026-12-17', valor: null, completo: false }, { dia: '2026-12-18', valor: 300, completo: false }, { dia: '2026-12-21', valor: 600, completo: false },
      { dia: '2026-12-22', valor: 0, completo: true }, { dia: '2026-12-23', valor: 1800, completo: true },
    ]);
  });

  it('marca só as ações concluídas daquela zona, e não as mostra a quem não trata', async () => {
    await acaoConcluida(as('2026-12-10', '09:00'));
    await acaoConcluida(as('2026-12-11', '09:00'), 'Outra zona', 'Z02');
    expect((await historicoDaZona(banco, 'Z03', true, AGORA)).acoes).toMatchObject([{ descricao: 'Fita no piso', dia: '2026-12-10', zona: { id: 'Z03' } }]);
    expect((await historicoDaZona(banco, 'Z03', false, AGORA)).acoes).toBeNull();
    expect((await (await entrar('OPERADOR')).get(`${P}/historico-zona?zona=Z03`).expect(200)).body.acoes).toBeNull();
    expect((await (await entrar()).get(`${P}/historico-zona?zona=Z03`).expect(200)).body.acoes).toEqual(expect.any(Array));
    await (await entrar()).get(`${P}/historico-zona?zona=Z99`).expect(404);
    await request(app).get(`${P}/historico-zona?zona=Z03`).expect(401);
  });
});

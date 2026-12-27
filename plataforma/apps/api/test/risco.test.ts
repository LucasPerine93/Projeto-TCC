import type { Indicadores, Observacao, TempoEmRisco } from '@sst/contracts';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { exigir } from '../src/ambiente.ts';
import { banco, bancoLimpo, criarAppTeste } from './auxiliar.ts';

const ORIGEM = 'http://localhost:5173';
const DEVICE = exigir('SEED_DEVICE_ID');
let app: ReturnType<typeof criarAppTeste>;
beforeEach(async () => {
  await bancoLimpo();
  app = criarAppTeste({ origens: [ORIGEM] });
});

type Presenca = NonNullable<Observacao['presence']>;
const ZERO: Presenca = { samples: 0, unverifiedSamples: 0, riskSamples: 0, withoutHelmet: 0, withoutVest: 0, withoutBoth: 0, fullPpeInRiskZone: 0, unverifiedInRiskZone: 0 };
/** Janela de 1 minuto. `presenca: null` imita uma placa anterior à D-72. */
const janela = (periodStart: string, presenca: Partial<Presenca> | null = {}, extra: Partial<Observacao> = {}): Observacao => {
  const presence = presenca && { ...ZERO, ...presenca };
  return { zoneId: 'Z03', zoneVersion: 1, periodStart, periodSeconds: 60, totalSamples: presence?.samples ?? 0, compliantSamples: 0, unknownSamples: 0, ...(presence && { presence }), ...extra };
};
const enviar = (observations: unknown[]) => request(app).post('/api/v1/edge/observations').set('Authorization', `Bearer ${exigir('SEED_DEVICE_TOKEN')}`).send({ deviceId: DEVICE, observations });

async function entrar(papel: 'ADMIN' | 'TECNICO' | 'OPERADOR' = 'OPERADOR') {
  const agente = request.agent(app);
  await agente.post('/api/v1/auth/login').set('Origin', ORIGEM).send({ email: exigir(`SEED_${papel}_EMAIL`), senha: exigir(`SEED_${papel}_PASSWORD`) }).expect(200);
  return agente;
}
/** 22/12/2026, terça-feira, dia inteiro em São Paulo (UTC-3). */
const DIA = 'de=2026-12-22T03:00:00Z&ate=2026-12-23T03:00:00Z';
const ler = async (q = DIA) => (await (await entrar()).get(`/api/v1/portal/tempo-em-risco?${q}`).expect(200)).body as TempoEmRisco;

describe('GET /portal/tempo-em-risco', () => {
  it('minuto sem ninguém é zero; minuto sem mensagem é sem dado', async () => {
    await enviar([janela('2026-12-22T13:00:00Z')]).expect(200); // 10h locais, piso vazio
    const t = await ler();
    const hora = (h: number) => t.porHora.find((x) => x.hora === h)!;
    expect(hora(10)).toMatchObject({ dia: '2026-12-22', observadoS: 60, riscoS: 0, semVerificacaoS: 0 });
    expect(hora(11)).toMatchObject({ observadoS: 0, riscoS: null, semVerificacaoS: null, parcelas: null });
    expect(t.porHora).toHaveLength(24);
    expect(t.total).toMatchObject({ observadoS: 60, riscoS: 0 });
    expect((await ler('de=2026-12-20T03:00:00Z&ate=2026-12-21T03:00:00Z')).total.riscoS).toBeNull();
  });

  it('soma parcelas, zonas, horas e turnos, com o sem verificação à parte e o fuso de São Paulo', async () => {
    await enviar([
      janela('2026-12-22T14:59:00Z', { samples: 40, riskSamples: 30, withoutHelmet: 10, withoutVest: 5, withoutBoth: 2, fullPpeInRiskZone: 9, unverifiedInRiskZone: 4, unverifiedSamples: 8 }), // 11h59
      janela('2026-12-22T14:59:00Z', { samples: 20, riskSamples: 3, withoutHelmet: 3, unverifiedSamples: 1 }, { zoneId: 'Z02' }),
      janela('2026-12-22T15:00:00Z', { samples: 7, riskSamples: 7, fullPpeInRiskZone: 7 }), // 12h: já é tarde
      janela('2026-12-23T01:00:00Z', { samples: 1, riskSamples: 1, fullPpeInRiskZone: 1 }), // 22h do mesmo dia local
    ]).expect(200);
    const t = await ler();
    expect(t).toMatchObject({ simulado: true, fuso: 'America/Sao_Paulo' });
    expect(t.total).toEqual({
      observadoS: 180, riscoS: 41, semVerificacaoS: 9, pessoasS: 68,
      parcelas: { withoutHelmet: 13, withoutVest: 5, withoutBoth: 2, fullPpeInRiskZone: 17, unverifiedInRiskZone: 4 },
    });
    expect(t.porTurno.map((x) => [x.turno, x.riscoS])).toEqual([['manha', 33], ['tarde', 7], ['fora', 1]]);
    expect(t.porZona.map((z) => [z.zoneId, z.riscoS])).toEqual([['Z01', null], ['Z02', 3], ['Z03', 38]]);
    expect(t.porDia.map((d) => [d.dia, d.riscoS])).toEqual([['2026-12-22', 41]]);
    const tarde = await ler(`${DIA}&turno=tarde&zona=Z03`);
    expect([tarde.total.riscoS, tarde.porHora.length, tarde.porZona.length, tarde.porTurno.length]).toEqual([7, 6, 1, 1]);
  });

  it('editar a zona depois não muda o tempo já contado', async () => {
    await enviar([janela('2026-12-22T13:00:00Z', { samples: 12, riskSamples: 12, fullPpeInRiskZone: 12 })]).expect(200);
    const antes = await ler();
    const tec = await entrar('TECNICO');
    await tec.put('/api/v1/portal/zonas/Z03').set('Origin', ORIGEM).send({
      name: 'Entorno da máquina', severity: 'LOW', restricted: false, requiredEpi: [], versaoBase: 1, polygonXZ: [{ x: 1, z: 1 }, { x: 2, z: 1 }, { x: 2, z: 2 }],
    }).expect(200);
    expect(await ler()).toEqual(antes);
  });

  it('janela de placa antiga fica guardada, mas conta como sem dado', async () => {
    await enviar([janela('2026-12-22T13:00:00Z', null)]).expect(200);
    expect(await banco.observationAggregate.findFirstOrThrow()).toMatchObject({ riskSamples: null, withoutHelmet: null });
    expect((await ler()).total).toMatchObject({ observadoS: 0, riscoS: null });
  });

  it('exige sessão; os três papéis leem; filtro inválido é 400', async () => {
    await request(app).get(`/api/v1/portal/tempo-em-risco?${DIA}`).expect(401);
    for (const p of ['ADMIN', 'TECNICO', 'OPERADOR'] as const) await (await entrar(p)).get(`/api/v1/portal/tempo-em-risco?${DIA}`).expect(200);
    await (await entrar()).get('/api/v1/portal/tempo-em-risco?turno=noite').expect(400);
  });
});

describe('parcelas que não somam o tempo em risco', () => {
  const torta = { samples: 5, riskSamples: 5, withoutHelmet: 3 };
  it('são recusadas pelo contrato', async () => {
    await enviar([janela('2026-12-22T13:00:00Z', torta)]).expect(400);
    expect(await banco.observationAggregate.count()).toBe(0);
  });
  it('são recusadas também pelo banco', async () => {
    const linha = { deviceId: DEVICE, zoneId: 'Z03', zoneVersion: 1, periodStart: new Date(), periodSeconds: 60, totalSamples: 5, compliantSamples: 0, unknownSamples: 0 };
    const { samples: presenceSamples, ...resto } = { ...ZERO, ...torta };
    await expect(banco.observationAggregate.create({ data: { ...linha, presenceSamples, ...resto } })).rejects.toThrow(/parcelas_do_risco/);
    await expect(banco.observationAggregate.create({ data: { ...linha, riskSamples: 0 } })).rejects.toThrow(/parcelas_do_risco/);
  });
});

it('zona de risco sem EPI exigido entra no tempo em risco e fica fora da taxa de conformidade', async () => {
  await banco.zoneVersion.create({ data: { zoneId: 'Z03', version: 2, name: 'Entorno da máquina', polygonXZ: [], severity: 'HIGH', restricted: true } });
  await enviar([
    janela('2026-12-22T13:00:00Z', { samples: 30, riskSamples: 30, fullPpeInRiskZone: 30 }, { zoneVersion: 2, compliantSamples: 30 }),
    janela('2026-12-22T13:00:00Z', { samples: 10, riskSamples: 4, withoutHelmet: 4 }, { zoneId: 'Z02', compliantSamples: 6 }),
  ]).expect(200);
  expect((await ler()).total.riscoS).toBe(34);
  const ind = (await (await entrar()).get(`/api/v1/portal/indicadores?${DIA}`).expect(200)).body as Indicadores;
  expect(ind.conformidade).toMatchObject({ amostras: 10, conformes: 6, tc: 0.6 });
});

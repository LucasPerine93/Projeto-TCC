import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { exigir } from '../src/ambiente.ts';
import { FiltroAnalise } from '@sst/contracts';
import { calcularAnalise, historicoDaZona } from '../src/portal/analise.ts';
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

const analisar = (f: Parameters<typeof FiltroAnalise.parse>[0] = {}, trata = true, agora = AGORA) => calcularAnalise(banco, FiltroAnalise.parse(f), trata, agora);
const mudarMeta = async (value: number | null, dia: string) =>
  banco.settingChange.create({ data: { key: 'metaRiscoMin', value, createdAt: as(dia, '10:00'), changedById: (await banco.user.findFirstOrThrow({ where: { role: 'ADMIN' } })).id } });
const ocorrencia = (dia: string, hora: string, zoneId = 'Z03', epi: { helmet?: 'PRESENT' | 'NOT_DETECTED' | 'UNKNOWN'; vest?: 'PRESENT' | 'NOT_DETECTED' } = {}) => banco.detectionEvent.create({
  data: { eventId: randomUUID(), deviceId: DEVICE, eventType: zoneId === 'Z03' ? 'ZONE_INTRUSION' : 'PPE_MISSING', capturedAt: as(dia, hora), zoneId, zoneVersion: 1, helmet: 'NOT_DETECTED', vest: 'PRESENT', ...epi },
});
const somar = (l: ({ valor: number | null } | null)[]) => l.reduce((s, x) => s + (x?.valor ?? 0), 0);

describe('Análise: cada gráfico soma o total', () => {
  beforeEach(async () => {
    await observar('2026-12-23', 12, 30);
    await observar('2026-12-22', 12, 20, { zoneId: 'Z02' });
    await observar('2026-12-19', 12, 10); // sábado com risco: conta no total e aparece
    await observar('2026-12-18', 3, 7, { hora: '19:00' }); // fora do turno
    await observar('2026-11-01', 12, 60); // fora dos 30 dias
    for (const [d, h, z, epi] of [['2026-12-23', '09:00', 'Z03', {}], ['2026-12-23', '15:10', 'Z02', { vest: 'NOT_DETECTED' }], ['2026-12-19', '10:00', 'Z03', { helmet: 'PRESENT' }], ['2026-12-10', '20:00', 'Z03', { helmet: 'UNKNOWN' }]] as const) await ocorrencia(d, h, z, epi);
  });

  it.each([
    [{}, (30 + 20 + 10 + 7) * 60], [{ zona: 'Z03' }, (30 + 10 + 7) * 60], [{ turno: 'manha' }, (30 + 20 + 10) * 60], [{ turno: 'fora' }, 7 * 60], [{ periodo: '7d', zona: 'Z02' }, 20 * 60], [{ periodo: '90d' }, (67 + 60) * 60],
    [{ medir: 'ocorrencias' }, 4], [{ medir: 'ocorrencias', zona: 'Z03' }, 3], [{ medir: 'ocorrencias', turno: 'tarde' }, 1],
  ] as const)('%o', async (f, total) => {
    const a = await analisar(f);
    expect(a.total).toBe(total);
    expect(somar(a.dias)).toBe(total);
    expect(somar(a.porZona)).toBe(total);
    expect(somar(a.semanaHora)).toBe(total);
    expect(somar(a.epi!)).toBe(total);
    // A parte em destaque é a zona nomeada na legenda, nunca mais que o dia.
    expect(a.dias.reduce((s, d) => s + (d.destaque ?? 0), 0)).toBe(a.porZona.find((z) => z.id === a.destaque?.id)?.valor);
    expect(a.dias.every((d) => (d.destaque ?? 0) <= (d.valor ?? 0))).toBe(true);
  });

  it('separa as ocorrências pelo que faltava', async () => {
    expect(Object.fromEntries((await analisar({ medir: 'ocorrencias' })).epi!.map((p) => [p.parcela, p.valor]))).toEqual({ withoutHelmet: 1, withoutVest: 0, withoutBoth: 1, fullPpeInRiskZone: 1, unverifiedInRiskZone: 1 });
  });
  it('sem dado não vira zero', async () => {
    const a = await analisar({ periodo: '7d' }, true, new Date('2026-06-10T18:00:00-03:00'));
    expect(a).toMatchObject({ total: null, media: null, faixa: null, epi: null, meta: null });
    expect(a.dias.every((d) => d.valor === null)).toBe(true);
  });
});

describe('Análise: média e meta', () => {
  it('dia incompleto fica fora da média e só conta na meta se já passou dela', async () => {
    await observar('2026-12-23', 12, 30); // 30 min
    await observar('2026-12-22', 12, 10); // 10 min
    await observar('2026-12-21', 4, 50); // incompleto, 50 min
    await observar('2026-12-18', 4, 5); // incompleto, 5 min
    await mudarMeta(20, '2026-12-01');
    const a = await analisar();
    expect(a.media).toEqual({ valor: 20 * 60, dias: 2 });
    expect(a.meta).toEqual({ acima: 2, de: 3, atual: 1200 }); // 23 e 21 passaram; 22 não; 18 não dá para saber
  });

  it('mudar a meta não altera os dias anteriores', async () => {
    for (const d of ['2026-12-21', '2026-12-22', '2026-12-23']) await observar(d, 12, 30);
    await mudarMeta(20, '2026-12-01');
    const metas = async () => (await analisar({ periodo: '7d' })).dias.slice(-3).map((d) => d.meta);
    expect(await metas()).toEqual([1200, 1200, 1200]);
    expect((await analisar({ periodo: '7d' })).meta).toMatchObject({ acima: 3, de: 3 });
    await mudarMeta(60, '2026-12-23');
    expect(await metas()).toEqual([1200, 1200, 3600]);
    expect((await analisar({ periodo: '7d' })).meta).toEqual({ acima: 2, de: 3, atual: 3600 });
    await mudarMeta(null, '2026-12-23');
    expect(await metas()).toEqual([1200, 1200, null]);
    for (const f of [{ zona: 'Z03' }, { turno: 'manha' }, { medir: 'ocorrencias' }] as const) expect((await analisar({ periodo: '7d', ...f })).meta).toBeNull();
  });
});

describe('Análise: antes e depois de uma ação', () => {
  const UTEIS = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21'];

  it('compara os 7 dias úteis de cada lado, sem o dia da ação, só na zona dela', async () => {
    for (const d of UTEIS) await observar(d, 12, d < '2026-12-10' ? 40 : d === '2026-12-10' ? 60 : 10);
    await observar('2026-12-11', 12, 60, { zoneId: 'Z02' });
    await acaoConcluida(as('2026-12-10', '11:00'));
    const [x] = (await analisar()).acoes!;
    expect(x).toMatchObject({
      descricao: 'Fita no piso', dia: '2026-12-10', semComparacao: null,
      antes: { de: '2026-12-01', ate: '2026-12-09', dias: 7, completos: 7, media: 40 * 60 }, depois: { de: '2026-12-11', ate: '2026-12-21', dias: 7, completos: 7, media: 10 * 60 },
    });
    // O destaque do gráfico é a zona da ação, mesmo com outra zona no piso.
    expect((await analisar()).destaque?.id).toBe('Z03');
  });

  it('com menos de 3 dias úteis depois, não compara', async () => {
    for (const d of UTEIS) await observar(d, 12, 20);
    await acaoConcluida(as('2026-12-18', '11:00'));
    expect((await analisar({}, true, as('2026-12-22', '08:00'))).acoes![0]).toMatchObject({ semComparacao: 'POUCOS_DIAS', depois: { dias: 2, completos: 1 } });
  });

  it('com a placa parada de um dos lados, não compara', async () => {
    for (const d of UTEIS) await observar(d, d > '2026-12-10' && d !== '2026-12-14' && d !== '2026-12-15' ? 5 : 12, 20);
    await acaoConcluida(as('2026-12-10', '11:00'));
    expect((await analisar()).acoes![0]).toMatchObject({ semComparacao: 'PLACA_PARADA', antes: { completos: 7 }, depois: { dias: 7, completos: 2 } });
  });

  it('quem não trata não vê as ações; a API confere o papel', async () => {
    await acaoConcluida(as('2026-12-10', '11:00'));
    expect((await analisar({}, false)).acoes).toBeNull();
    expect((await (await entrar('OPERADOR')).get(`${P}/analise?periodo=30d`).expect(200)).body.acoes).toBeNull();
    await (await entrar()).get(`${P}/analise?periodo=ano`).expect(400);
    await request(app).get(`${P}/analise`).expect(401);
  });

  it('avisa quando o cenário foi montado', async () => {
    expect((await analisar()).montado).toBe(false);
    await banco.site.updateMany({ data: { staged: true } });
    expect((await analisar()).montado).toBe(true);
    expect((await historicoDaZona(banco, 'Z03', true, AGORA)).montado).toBe(true);
  });
});

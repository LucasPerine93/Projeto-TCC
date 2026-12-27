import { exigir } from '@sst/api/ambiente';
import { criarBanco } from '@sst/api/banco';
import { configDaPlaca } from '@sst/api/linhas';
import { calcularTempoEmRisco } from '@sst/api/risco';
import { horaLocal, turnoDaHora, type ConfigBorda } from '@sst/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { subirServidorDeEnsaio, type ServidorDeEnsaio } from '../src/ensaio/servidor.ts';
import { idaAMaquina } from '../src/historico/demonstracao.ts';
import { simularDia } from '../src/historico/gerar.ts';
import { gravarHistorico } from '../src/historico/gravar.ts';

const banco = criarBanco(exigir('TEST_DATABASE_URL'));
let s: ServidorDeEnsaio;
let config: ConfigBorda;
beforeAll(async () => {
  s = await subirServidorDeEnsaio();
  config = await configDaPlaca(banco, await banco.device.findUniqueOrThrow({ where: { id: s.deviceId } }));
});
afterAll(async () => {
  await banco.$disconnect();
  await s.fechar();
});
const risco = (d: ReturnType<typeof simularDia>) => d.observacoes.reduce((t, o) => t + o.presence!.riskSamples, 0);

describe('histórico simulado em tempo acelerado', () => {
  it('o mesmo dia sai sempre igual; outra semente ou outro dia sai diferente', () => {
    const dia = simularDia('2026-12-22', config);
    expect(simularDia('2026-12-22', config)).toEqual(dia);
    expect(simularDia('2026-12-22', config, 1).observacoes).not.toEqual(dia.observacoes);
    expect(risco(dia)).toBeGreaterThan(0);
  });

  it('segue o turno: fora dele a placa olha e não vê ninguém', () => {
    const { observacoes, eventos } = simularDia('2026-12-22', config);
    expect(observacoes).toHaveLength(1440 * 3);
    const foraDoTurno = observacoes.filter((o) => turnoDaHora(horaLocal(Date.parse(o.periodStart)).hora) === 'fora');
    expect(foraDoTurno.length).toBe(12 * 60 * 3);
    expect(foraDoTurno.every((o) => o.totalSamples === 0)).toBe(true);
    expect(eventos.filter((e) => e.eventType !== 'EVENT_RESOLVED').every((e) => turnoDaHora(horaLocal(Date.parse(e.capturedAt)).hora) !== 'fora')).toBe(true);
  });

  it.each(['2026-12-25', '2026-12-20', '2026-11-20'])('%s, feriado ou domingo, não tem operação: zero, com a placa ligada', (dia) => {
    const d = simularDia(dia, config);
    expect([d.operacao, d.falha, d.observacoes.length, risco(d), d.eventos.length]).toEqual([false, null, 1440 * 3, 0, 0]);
  });
});

it('grava, não duplica, aparece como simulado e separa zero, dia incompleto e sem dado', async () => {
  // 24 a 28/11: quatro dias úteis, dois deles com a placa parada por um período, e um sábado.
  const agora = new Date('2026-11-29T15:00:00Z');
  const r = await gravarHistorico(banco, s.deviceId, { dias: 5, agora });
  expect(r.dias.map((d) => [d.operacao, d.falha !== null])).toEqual([[true, false], [true, true], [true, true], [true, false], [false, false]]);
  await gravarHistorico(banco, s.deviceId, { dias: 5, agora });
  expect([await banco.detectionEvent.count(), await banco.observationAggregate.count()]).toEqual([r.eventos, r.janelas]);

  const antes = new Date(r.de.getTime() - 24 * 3_600_000);
  const t = await calcularTempoEmRisco(banco, antes, r.ate);
  expect(t.simulado).toBe(true);
  expect(t.porDia).toHaveLength(6);
  expect(t.porDia[0]).toMatchObject({ observadoS: 0, riscoS: null });
  for (const [i, d] of r.dias.entries()) {
    const parado = d.falha ? (+d.falha.ate - +d.falha.de) / 1000 : 0;
    expect(t.porDia[i + 1]).toMatchObject({ dia: d.dia, observadoS: 86_400 - parado });
    if (!d.operacao) expect(t.porDia[i + 1]!.riscoS).toBe(0);
  }
  const soma = (l: { riscoS: number | null }[]) => l.reduce((x, y) => x + (y.riscoS ?? 0), 0);
  for (const l of [t.porDia, t.porHora, t.porZona, t.porTurno]) expect(soma(l)).toBe(t.total.riscoS);
  expect(Object.values(t.total.parcelas!).reduce((a, b) => a + b)).toBe(t.total.riscoS);
});

it('recusa placa que não é simulada e não se mistura com outros dados do período', async () => {
  const agora = new Date('2026-12-26T15:00:00Z');
  await banco.device.update({ where: { id: s.deviceId }, data: { simulated: false } });
  await expect(gravarHistorico(banco, s.deviceId, { dias: 1, agora })).rejects.toThrow('não é simulado');
  await banco.device.update({ where: { id: s.deviceId }, data: { simulated: true } });
  await banco.detectionEvent.create({ data: { eventId: crypto.randomUUID(), deviceId: s.deviceId, eventType: 'PPE_MISSING', capturedAt: new Date('2026-12-25T12:00:00Z') } });
  await expect(gravarHistorico(banco, s.deviceId, { dias: 1, agora })).rejects.toThrow('Nada foi gravado');
});

describe('cenário montado de demonstração', () => {
  const as = (dia: string, hora: string) => Date.parse(`${dia}T${hora}:00-03:00`);
  it('só mexe na ida à máquina: pico das 14h às 16h e efeito da fita, que passa', () => {
    expect([13, 14, 15, 16].map((h) => idaAMaquina(as('2026-12-02', `${h}:30`)))).toEqual([1, 4, 4, 1]);
    expect([idaAMaquina(as('2026-12-10', '11:00')), idaAMaquina(as('2026-12-10', '11:30'))]).toEqual([1, 0.3]);
    expect(['2026-12-15', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23'].map((d) => idaAMaquina(as(d, '10:00')))).toEqual([0.3, 0.4, 0.7, 0.9, 1]);
  });
  it('sem o cenário, o dia sai exatamente como antes', () => {
    const dia = '2026-12-22';
    expect(simularDia(dia, config, undefined, { idaAMaquina: () => 1 })).toEqual(simularDia(dia, config));
  });
  it('o dia de hoje para na hora marcada, e as posições em risco somam o mesmo que o agregado', () => {
    const ate = new Date('2026-12-23T09:00:00-03:00');
    const d = simularDia('2026-12-23', config, undefined, { ate, comRastros: true });
    expect(d.observacoes).toHaveLength(9 * 60 * 3);
    expect(Math.max(...d.rastros.map((r) => Date.parse(r.capturedAt)))).toBeLessThan(+ate);
    expect(d.rastros.filter((r) => r.risk)).toHaveLength(risco(d));
  });
});

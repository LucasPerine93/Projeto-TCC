import type { EpiAssessment, ZonaVigente } from '@sst/contracts';
import { pontoEmPoligono } from '@sst/contracts';
import { describe, expect, it } from 'vitest';
import { Amostragem } from '../src/regras/amostragem.ts';
import { MaquinaZonas, type Observacao } from '../src/regras/maquina.ts';

const quadrado = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }, { x: 0, z: 4 }];
const zona = (extra: Partial<ZonaVigente> = {}): ZonaVigente => ({ zoneId: 'Z02', version: 1, name: 'z', severity: 'MEDIUM', restricted: false, polygonXZ: quadrado, requiredEpi: ['HELMET'], ...extra });
const ob = (t: number, helmet: EpiAssessment, x = 2): Observacao => ({
  trackRef: 't-1', instante: t, posicao: { x, z: 2 }, ppe: { helmet, vest: 'PRESENT' }, confianca: { person: 0.9, helmet: null, vest: 0.9 },
});
const ctx = { homographyVersion: 1, modelVersion: 'm' };
const dentro = (p: { x: number; z: number }, z: ZonaVigente) => pontoEmPoligono(p, z.polygonXZ);

function rodar(seq: [number, EpiAssessment, number?][], zonas = [zona()]) {
  const m = new MaquinaZonas(1500);
  const eventos = seq.flatMap(([t, h, x]) => m.passo([ob(t, h, x)], zonas, dentro, ctx));
  return { m, eventos };
}

describe('ciclo de vida por rastro e zona (Figura 6)', () => {
  it('só confirma após a persistência mínima e resolve com o EPI de volta', () => {
    const { eventos } = rodar([[0, 'NOT_DETECTED'], [1000, 'NOT_DETECTED'], [1600, 'NOT_DETECTED'], [3000, 'PRESENT']]);
    expect(eventos.map((e) => e.eventType)).toEqual(['PPE_MISSING', 'EVENT_RESOLVED']);
    expect(eventos[1]!.relatedEventId).toBe(eventos[0]!.eventId);
    expect(eventos[0]).toMatchObject({ zoneId: 'Z02', zoneVersion: 1, trackRef: 't-1', capturedAt: new Date(1600).toISOString() });
  });

  it('falha curta não vira evento (SUSPEITO → NORMAL)', () => {
    expect(rodar([[0, 'NOT_DETECTED'], [1000, 'NOT_DETECTED'], [1200, 'PRESENT'], [5000, 'PRESENT']]).eventos).toEqual([]);
  });

  it('incerteza sustentada vira INDETERMINATE, nunca ausência de EPI', () => {
    const { eventos } = rodar([[0, 'UNKNOWN'], [800, 'UNKNOWN'], [1600, 'UNKNOWN'], [9000, 'UNKNOWN']]);
    expect(eventos.map((e) => e.eventType)).toEqual(['INDETERMINATE']);
  });

  it('incerteza não resolve um evento já confirmado', () => {
    const { eventos } = rodar([[0, 'NOT_DETECTED'], [1600, 'NOT_DETECTED'], [2000, 'UNKNOWN'], [6000, 'UNKNOWN']]);
    expect(eventos.map((e) => e.eventType)).toEqual(['PPE_MISSING']);
  });

  it('zona restrita gera ZONE_INTRUSION, sinal vermelho, e sair da zona resolve', () => {
    const z = zona({ zoneId: 'Z03', restricted: true });
    const { m, eventos } = rodar([[0, 'NOT_DETECTED'], [1600, 'NOT_DETECTED']], [z]);
    expect(eventos.map((e) => e.eventType)).toEqual(['ZONE_INTRUSION']);
    expect(m.sinal()).toEqual({ sinal: 'VERMELHO', zonas: { Z03: 'VERMELHO' } });
    const saida = m.passo([ob(2000, 'NOT_DETECTED', 9)], [z], dentro, ctx);
    expect(saida.map((e) => [e.eventType, e.relatedEventId])).toEqual([['EVENT_RESOLVED', eventos[0]!.eventId]]);
    expect(m.sinal().sinal).toBe('VERDE');
  });

  it('zona comum confirmada deixa o sinal âmbar', () => {
    expect(rodar([[0, 'NOT_DETECTED'], [1600, 'NOT_DETECTED']]).m.sinal().sinal).toBe('AMBAR');
  });
});

it('amostragem: uma amostra por segundo, indeterminadas separadas, janela fechada na virada', () => {
  const a = new Amostragem(60);
  const z = [zona()];
  const estados: EpiAssessment[] = ['PRESENT', 'PRESENT', 'NOT_DETECTED', 'UNKNOWN'];
  estados.forEach((h, s) => {
    a.registrar(s * 1000, 't-1', { helmet: h, vest: 'PRESENT' }, z);
    a.registrar(s * 1000 + 500, 't-1', { helmet: h, vest: 'PRESENT' }, z); // mesmo segundo: ignorado
  });
  const [obs] = a.registrar(60_000, 't-1', { helmet: 'PRESENT', vest: 'PRESENT' }, z);
  expect(obs).toMatchObject({ zoneId: 'Z02', periodStart: new Date(0).toISOString(), totalSamples: 4, compliantSamples: 2, unknownSamples: 1 });
});

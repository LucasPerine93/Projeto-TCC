import type { EpiAssessment, ZonaVigente } from '@sst/contracts';
import { EventoBorda, pontoEmPoligono } from '@sst/contracts';
import { describe, expect, it } from 'vitest';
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

  it('quem some da cena encerra sem posição; quem sai andando encerra onde foi visto (D-106)', () => {
    const { m, eventos } = rodar([[0, 'NOT_DETECTED'], [1600, 'NOT_DETECTED']]);
    const [fim] = m.passo([], [zona()], dentro, ctx, 3000);
    expect(fim).toMatchObject({ eventType: 'EVENT_RESOLVED', position: null, relatedEventId: eventos[0]!.eventId, capturedAt: new Date(3000).toISOString() });
    expect(EventoBorda.safeParse(fim).success).toBe(true);
    const saida = rodar([[0, 'NOT_DETECTED'], [1600, 'NOT_DETECTED'], [2000, 'NOT_DETECTED', 9]]).eventos[1];
    expect(saida).toMatchObject({ eventType: 'EVENT_RESOLVED', position: { x: 9, z: 2 } });
  });

  it('zona comum confirmada deixa o sinal âmbar', () => {
    expect(rodar([[0, 'NOT_DETECTED'], [1600, 'NOT_DETECTED']]).m.sinal().sinal).toBe('AMBAR');
  });
});

describe('zona de risco: a presença já é o risco (D-73)', () => {
  it.each(['PRESENT', 'UNKNOWN', 'NOT_DETECTED'] as const)('capacete %s gera ZONE_INTRUSION e só a saída encerra', (h) => {
    const { eventos } = rodar([[0, h], [1600, h], [3000, 'PRESENT'], [5000, 'PRESENT'], [6000, 'PRESENT', 9]], [zona({ restricted: true })]);
    expect(eventos.map((e) => [e.eventType, e.ppe.helmet])).toEqual([['ZONE_INTRUSION', h], ['EVENT_RESOLVED', 'PRESENT']]);
  });
});

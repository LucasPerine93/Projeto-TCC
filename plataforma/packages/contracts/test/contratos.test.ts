import { describe, expect, it } from 'vitest';
import { EventoBorda, LoteEventos, Observacao, PoligonoXZ } from '../src/index.ts';

const evento = {
  eventId: '0b8f6b52-6c0e-4a53-9d8e-0d6f3c3c7a11',
  eventType: 'PPE_MISSING',
  capturedAt: '2026-12-11T12:00:00Z',
  zoneId: 'Z03',
  zoneVersion: 4,
  homographyVersion: 2,
  modelVersion: 'ei-model-1127250-2',
  position: { x: 2.45, z: 3.18 },
  ppe: { helmet: 'PRESENT', vest: 'NOT_DETECTED' },
  confidence: { person: 0.94, helmet: 0.91, vest: null },
};

describe('evento da borda', () => {
  it('aceita o exemplo do contrato B.5', () => expect(EventoBorda.parse(evento)).toEqual(evento));
  it.each([
    ['UUID inválido', { eventId: 'abc' }],
    ['tipo desconhecido', { eventType: 'FACE_MATCH' }],
    ['horário sem fuso', { capturedAt: '2026-12-11T12:00:00' }],
    ['horário fora de UTC', { capturedAt: '2026-12-11T12:00:00-03:00' }],
    ['EPI booleano', { ppe: { helmet: true, vest: false } }],
    ['confiança acima de 1', { confidence: { person: 1.2, helmet: null, vest: null } }],
    ['posição não finita', { position: { x: Number.NaN, z: 1 } }],
    ['sem versão da zona', { zoneVersion: undefined }],
  ])('rejeita %s', (_nome, troca) => expect(EventoBorda.safeParse({ ...evento, ...troca }).success).toBe(false));

  it('o envelope não derruba o lote por causa de um evento inválido', () => {
    const lote = { deviceId: 'uno-q-001', batchId: evento.eventId, events: [evento, { lixo: true }] };
    expect(LoteEventos.safeParse(lote).success).toBe(true);
  });
});

it('observação não pode ter mais conformes e indeterminadas que o total', () => {
  const o = { zoneId: 'Z01', zoneVersion: 1, periodStart: evento.capturedAt, periodSeconds: 60, totalSamples: 10 };
  expect(Observacao.safeParse({ ...o, compliantSamples: 7, unknownSamples: 3 }).success).toBe(true);
  expect(Observacao.safeParse({ ...o, compliantSamples: 8, unknownSamples: 3 }).success).toBe(false);
});

it('polígono inválido é recusado pelo schema com mensagem legível', () => {
  const r = PoligonoXZ.safeParse([{ x: 0, z: 0 }, { x: 1, z: 1 }]);
  expect(r.error?.issues[0]?.message).toContain('3 vértices');
});

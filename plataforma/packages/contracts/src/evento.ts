import { z } from 'zod';
import { Confianca, DeviceId, EstadosEpi, InstanteUtc, PosicaoMetros, TrackRef, Versao, ZoneId } from './comum.ts';

export const EventType = z.enum(['PPE_MISSING', 'ZONE_INTRUSION', 'EVENT_RESOLVED', 'INDETERMINATE']);
export type EventType = z.infer<typeof EventType>;

export const EventoBorda = z.object({
  eventId: z.uuid(),
  eventType: EventType,
  capturedAt: InstanteUtc,
  zoneId: ZoneId,
  zoneVersion: Versao,
  homographyVersion: Versao,
  modelVersion: z.string().min(1).max(100),
  /** Nula só no registro de fim, quando a pessoa já não é vista (D-106). Ocorrência sempre diz onde foi. */
  position: PosicaoMetros.nullable(),
  ppe: EstadosEpi,
  confidence: z.object({
    person: Confianca,
    helmet: Confianca.nullable(),
    vest: Confianca.nullable(),
  }),
  // Extensões opcionais ao contrato B.5 (docs/DECISOES.md, D-03)
  relatedEventId: z.uuid().optional(),
  trackRef: TrackRef.optional(),
  evidenceSha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
}).refine((e) => e.position !== null || e.eventType === 'EVENT_RESOLVED', { path: ['position'], message: 'Só o registro de fim pode vir sem posição.' });
export type EventoBorda = z.infer<typeof EventoBorda>;

export const LIMITE_EVENTOS_POR_LOTE = 100;
export const LIMITE_BYTES_POR_LOTE = 256 * 1024;

/**
 * Envelope do lote. Os eventos ficam como `unknown` de propósito: cada um é validado
 * individualmente com EventoBorda, para que um evento inválido não derrube o lote.
 */
export const LoteEventos = z.object({
  deviceId: DeviceId,
  batchId: z.uuid(),
  events: z.array(z.unknown()).min(1),
});
export type LoteEventos = { deviceId: string; batchId: string; events: EventoBorda[] };

export const MotivoRejeicao = z.enum(['SCHEMA_INVALID', 'ZONE_UNKNOWN', 'EVENT_ID_CONFLICT', 'INTERNAL_ERROR']);
export type MotivoRejeicao = z.infer<typeof MotivoRejeicao>;

export const EventoRejeitado = z.object({
  /** Nulo quando o próprio eventId é ilegível; nesse caso `index` localiza o item no lote. */
  eventId: z.string().nullable(),
  index: z.int().nonnegative().optional(),
  reason: MotivoRejeicao,
  retryable: z.boolean(),
});
export type EventoRejeitado = z.infer<typeof EventoRejeitado>;

export const RespostaLote = z.object({
  requestId: z.uuid(),
  acceptedEventIds: z.array(z.uuid()),
  duplicateEventIds: z.array(z.uuid()),
  rejectedEvents: z.array(EventoRejeitado),
});
export type RespostaLote = z.infer<typeof RespostaLote>;

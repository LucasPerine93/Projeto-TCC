import type { EventoResumo } from '@sst/contracts';
import type { Prisma } from '../gerado/prisma/client.ts';

/** Campos necessários para montar EventoResumo. Nunca inclui o hash da evidência. */
export const INCLUIR_RESUMO = {
  device: { select: { simulated: true } },
  zone: { select: { id: true, name: true, severity: true } },
  review: { select: { reason: true } },
} satisfies Prisma.DetectionEventInclude;

type EventoComResumo = Prisma.DetectionEventGetPayload<{ include: typeof INCLUIR_RESUMO }>;

export function resumoEvento(e: EventoComResumo): EventoResumo {
  return {
    eventId: e.eventId,
    eventType: e.eventType,
    capturedAt: e.capturedAt.toISOString(),
    receivedAt: e.receivedAt.toISOString(),
    deviceId: e.deviceId,
    simulado: e.device.simulated,
    zone: e.zone ? { id: e.zone.id, name: e.zone.name, version: e.zoneVersion, severity: e.zone.severity } : null,
    position: e.xMeters !== null && e.zMeters !== null ? { x: e.xMeters, z: e.zMeters } : null,
    ppe: { helmet: e.helmet, vest: e.vest },
    incidentId: e.incidentId,
    relatedEventId: e.relatedEventId,
    review: e.review ? { reason: e.review.reason } : null,
  };
}

export const iso = (d: Date | null) => (d ? d.toISOString() : null);

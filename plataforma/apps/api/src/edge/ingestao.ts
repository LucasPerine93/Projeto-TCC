import { randomUUID } from 'node:crypto';
import { EventoBorda, type EventoRejeitado, type RespostaLote } from '@sst/contracts';
import type { Banco } from '../banco.ts';
import type { DispositivoAutenticado } from './autenticacao.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function idLegivel(item: unknown): string | null {
  const id = (item as { eventId?: unknown } | null)?.eventId;
  return typeof id === 'string' && UUID.test(id) ? id.toLowerCase() : null;
}

/**
 * Processa um lote com confirmação parcial (TCC 3.6.3):
 * - cada evento é validado sozinho; um inválido não impede os demais;
 * - a gravação usa INSERT ... ON CONFLICT DO NOTHING: duplicata nunca cria linha;
 * - a resposta só é montada depois do commit, então "aceito" significa "persistido".
 */
export async function ingerirLote(banco: Banco, dispositivo: DispositivoAutenticado, itens: unknown[]): Promise<RespostaLote> {
  const rejeitados: EventoRejeitado[] = [];
  const validos = new Map<string, EventoBorda>();
  const repetidosNoLote = new Set<string>();

  itens.forEach((item, index) => {
    const r = EventoBorda.safeParse(item);
    if (!r.success) {
      rejeitados.push({ eventId: idLegivel(item), index, reason: 'SCHEMA_INVALID', retryable: false });
      return;
    }
    const id = r.data.eventId.toLowerCase();
    if (validos.has(id)) repetidosNoLote.add(id);
    else validos.set(id, { ...r.data, eventId: id });
  });

  // A zona precisa existir nessa versão e pertencer à área do dispositivo.
  const pares = [...new Set([...validos.values()].map((e) => `${e.zoneId}\u0000${e.zoneVersion}`))];
  const conhecidas = new Set(
    (
      await banco.zoneVersion.findMany({
        where: { OR: pares.map((p) => { const [zoneId, v] = p.split('\u0000'); return { zoneId: zoneId!, version: Number(v) }; }), zone: { areaId: dispositivo.areaId } },
        select: { zoneId: true, version: true },
      })
    ).map((z) => `${z.zoneId}\u0000${z.version}`),
  );
  for (const [id, e] of validos) {
    if (!conhecidas.has(`${e.zoneId}\u0000${e.zoneVersion}`)) {
      rejeitados.push({ eventId: id, reason: 'ZONE_UNKNOWN', retryable: false });
      validos.delete(id);
      repetidosNoLote.delete(id);
    }
  }

  const aceitos: string[] = [];
  const duplicados = new Set<string>(repetidosNoLote);
  if (validos.size > 0) {
    const ids = [...validos.keys()];
    await banco.$transaction(async (tx) => {
      const criados = await tx.detectionEvent.createManyAndReturn({
        data: [...validos.values()].map((e) => ({
          eventId: e.eventId,
          deviceId: dispositivo.id,
          eventType: e.eventType,
          capturedAt: new Date(e.capturedAt),
          zoneId: e.zoneId,
          zoneVersion: e.zoneVersion,
          homographyVersion: e.homographyVersion,
          modelVersion: e.modelVersion,
          xMeters: e.position.x,
          zMeters: e.position.z,
          helmet: e.ppe.helmet,
          vest: e.ppe.vest,
          personConfidence: e.confidence.person,
          helmetConfidence: e.confidence.helmet,
          vestConfidence: e.confidence.vest,
          relatedEventId: e.relatedEventId?.toLowerCase() ?? null,
          trackRef: e.trackRef ?? null,
          evidenceSha256: e.evidenceSha256 ?? null,
        })),
        skipDuplicates: true,
        select: { eventId: true },
      });
      const novos = new Set(criados.map((c) => c.eventId));
      const existentes = ids.filter((id) => !novos.has(id));
      const donos = new Map(
        (await tx.detectionEvent.findMany({ where: { eventId: { in: existentes } }, select: { eventId: true, deviceId: true } }))
          .map((e) => [e.eventId, e.deviceId]),
      );
      for (const id of ids) {
        if (novos.has(id)) aceitos.push(id);
        else if (donos.get(id) === dispositivo.id) duplicados.add(id);
        else {
          // Mesmo UUID gravado por outra placa: confirmar como duplicata faria esta borda descartar um evento não salvo.
          rejeitados.push({ eventId: id, reason: 'EVENT_ID_CONFLICT', retryable: false });
          duplicados.delete(id);
        }
      }
    });
  }

  return { requestId: randomUUID(), acceptedEventIds: aceitos, duplicateEventIds: [...duplicados], rejectedEvents: rejeitados };
}

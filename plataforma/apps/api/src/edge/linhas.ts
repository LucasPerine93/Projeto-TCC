import { createHash } from 'node:crypto';
import { ConfigBorda, type CodigoEpi, type EventoBorda, type Observacao } from '@sst/contracts';
import type { Banco } from '../banco.ts';
import type { Prisma } from '../gerado/prisma/client.ts';

/** Do contrato da placa para as colunas do banco. A ingestão e o histórico simulado usam as mesmas funções. */
export const linhaEvento = (e: EventoBorda, deviceId: string) => ({
  eventId: e.eventId.toLowerCase(), deviceId, eventType: e.eventType, capturedAt: new Date(e.capturedAt),
  zoneId: e.zoneId, zoneVersion: e.zoneVersion, homographyVersion: e.homographyVersion, modelVersion: e.modelVersion,
  xMeters: e.position?.x ?? null, zMeters: e.position?.z ?? null, helmet: e.ppe.helmet, vest: e.ppe.vest,
  personConfidence: e.confidence.person, helmetConfidence: e.confidence.helmet, vestConfidence: e.confidence.vest,
  relatedEventId: e.relatedEventId?.toLowerCase() ?? null, trackRef: e.trackRef ?? null, evidenceSha256: e.evidenceSha256 ?? null,
}) satisfies Prisma.DetectionEventCreateManyInput;

/** Placa antiga não manda `presence`: grava nulo ("sem dado"), nunca zero. */
export const linhaObservacao = (o: Observacao, deviceId: string) => ({
  deviceId, zoneId: o.zoneId, zoneVersion: o.zoneVersion, periodStart: new Date(o.periodStart), periodSeconds: o.periodSeconds,
  totalSamples: o.totalSamples, compliantSamples: o.compliantSamples, unknownSamples: o.unknownSamples,
  presenceSamples: o.presence?.samples ?? null, unverifiedSamples: o.presence?.unverifiedSamples ?? null, riskSamples: o.presence?.riskSamples ?? null,
  withoutHelmet: o.presence?.withoutHelmet ?? null, withoutVest: o.presence?.withoutVest ?? null, withoutBoth: o.presence?.withoutBoth ?? null,
  fullPpeInRiskZone: o.presence?.fullPpeInRiskZone ?? null, unverifiedInRiskZone: o.presence?.unverifiedInRiskZone ?? null,
}) satisfies Prisma.ObservationAggregateCreateManyInput;

/** Configuração vigente da placa, com as zonas ativas e os EPIs da versão atual de cada uma. */
export async function configDaPlaca(banco: Banco, d: { id: string; areaId: string }): Promise<ConfigBorda> {
  const [area, calibracao, zonas] = await Promise.all([
    banco.area.findUniqueOrThrow({ where: { id: d.areaId } }),
    banco.calibration.findFirst({ where: { deviceId: d.id }, orderBy: { version: 'desc' }, select: { version: true } }),
    banco.zone.findMany({ where: { areaId: d.areaId, active: true }, orderBy: { id: 'asc' } }),
  ]);
  const regras = await banco.zoneEpiRule.findMany({
    where: { required: true, OR: zonas.map((z) => ({ zoneId: z.id, version: z.version })) },
    include: { epiType: { select: { code: true } } },
  });
  const zones = zonas.map((z) => ({
    zoneId: z.id, version: z.version, name: z.name, severity: z.severity, restricted: z.restricted, polygonXZ: z.polygonXZ,
    requiredEpi: regras.filter((g) => g.zoneId === z.id).map((g) => g.epiType.code as CodigoEpi).sort(),
  }));
  const configVersion = createHash('sha256').update(JSON.stringify([area.widthM, area.lengthM, calibracao?.version, zones])).digest('hex').slice(0, 16);
  // Valida a própria saída: a borda nunca recebe uma configuração fora do contrato.
  return ConfigBorda.parse({
    deviceId: d.id, configVersion, floor: { widthM: area.widthM, lengthM: area.lengthM },
    homographyVersion: calibracao?.version ?? null, zones,
  });
}

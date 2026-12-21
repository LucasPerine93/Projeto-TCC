import type { CodigoEpi, Planta, PoseCamera, ZonaPlanta } from '@sst/contracts';
import type { Banco } from '../banco.ts';
import type { Prisma } from '../gerado/prisma/client.ts';

type Cliente = Banco | Prisma.TransactionClient;

/** Área única da demonstração. Com mais de uma, o portal passaria a escolher a área. */
export const areaPrincipal = (banco: Cliente) => banco.area.findFirstOrThrow({ orderBy: { name: 'asc' } });

export async function lerZonas(banco: Cliente, filtro: Prisma.ZoneWhereInput = {}): Promise<ZonaPlanta[]> {
  const zonas = await banco.zone.findMany({ where: filtro, orderBy: { id: 'asc' } });
  if (!zonas.length) return [];
  const regras = await banco.zoneEpiRule.findMany({
    where: { required: true, OR: zonas.map((z) => ({ zoneId: z.id, version: z.version })) },
    select: { zoneId: true, epiType: { select: { code: true } } },
  });
  return zonas.map((z) => ({
    id: z.id, name: z.name, severity: z.severity, restricted: z.restricted, version: z.version, active: z.active,
    polygonXZ: z.polygonXZ as { x: number; z: number }[],
    requiredEpi: regras.filter((g) => g.zoneId === z.id).map((g) => g.epiType.code as CodigoEpi).sort(),
  }));
}

export async function lerPlanta(banco: Cliente): Promise<Planta> {
  const area = await areaPrincipal(banco);
  const [zonas, calibracao] = await Promise.all([
    lerZonas(banco, { areaId: area.id }),
    banco.calibration.findFirst({ where: { device: { areaId: area.id } }, orderBy: [{ createdAt: 'desc' }, { version: 'desc' }] }),
  ]);
  const pose = calibracao?.cameraPose as Omit<PoseCamera, 'aspect'> | null | undefined;
  return {
    piso: { widthM: area.widthM, lengthM: area.lengthM },
    zonas,
    camera: pose && calibracao ? { ...pose, aspect: calibracao.imageWidth / calibracao.imageHeight } : null,
  };
}

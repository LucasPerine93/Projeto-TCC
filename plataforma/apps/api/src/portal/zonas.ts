import { PAPEIS_TRATATIVA, PedidoAtivarZona, PedidoAtualizarZona, PedidoSalvarZona, ZoneId, foraDoPiso, type CodigoEpi, type VersaoZona } from '@sst/contracts';
import { Router, type Request } from 'express';
import type { z } from 'zod';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import type { Prisma } from '../gerado/prisma/client.ts';
import type { Barramento } from '../tempo-real/barramento.ts';
import { validar } from '../validar.ts';
import { auditar } from './auditoria.ts';
import { areaPrincipal, lerZonas } from './planta.ts';
import { exigirPapel } from './sessao.ts';

const idZona = (id: unknown) => {
  if (!ZoneId.safeParse(id).success) throw new ErroHttp(404, 'NOT_FOUND');
  return id as string;
};

async function idsEpi(tx: Prisma.TransactionClient, codigos: readonly CodigoEpi[]) {
  const tipos = await tx.epiType.findMany({ where: { code: { in: [...codigos] } }, select: { id: true, code: true } });
  return codigos.map((c) => tipos.find((t) => t.code === c)!.id);
}

/** Próximo identificador livre (Z01, Z02...), contando também as desativadas. */
async function proximoId(tx: Prisma.TransactionClient) {
  const ids = await tx.zone.findMany({ select: { id: true } });
  const n = Math.max(0, ...ids.map((z) => /^Z(\d+)$/.exec(z.id)?.[1]).filter(Boolean).map(Number));
  return `Z${String(n + 1).padStart(2, '0')}`;
}

/**
 * Editor de zonas (B.7, item 4). Cada gravação cria uma versão imutável em ZoneVersion; eventos antigos
 * continuam apontando para a versão com que foram decididos. A borda recebe a mudança pelo /edge/config.
 */
export function rotasZonas(banco: Banco, barramento: Barramento) {
  const r = Router();

  const publicar = async (id: string) => {
    const [zona] = await lerZonas(banco, { id });
    if (zona) barramento.publicar({ tipo: 'zona', dados: zona });
    return zona!;
  };

  const conferirPiso = async (tx: Prisma.TransactionClient, poligono: { x: number; z: number }[]) => {
    const area = await areaPrincipal(tx);
    if (foraDoPiso(poligono, { widthM: area.widthM, lengthM: area.lengthM })) {
      throw new ErroHttp(422, 'ZONE_OUT_OF_FLOOR', `Os vértices precisam ficar dentro do piso de ${area.widthM} × ${area.lengthM} m.`);
    }
    return area;
  };

  const novaVersao = async (tx: Prisma.TransactionClient, req: Request, zoneId: string, version: number, z: z.output<typeof PedidoSalvarZona>) => {
    const epis = await idsEpi(tx, z.requiredEpi);
    await tx.zoneVersion.create({
      data: {
        zoneId, version, name: z.name, severity: z.severity, restricted: z.restricted, polygonXZ: z.polygonXZ, createdById: req.usuario!.id,
        rules: { create: epis.map((epiTypeId) => ({ epiTypeId })) },
      },
    });
  };

  r.get('/zonas', async (_req, res) => {
    res.json(await lerZonas(banco, { areaId: (await areaPrincipal(banco)).id }));
  });

  r.use('/zonas', exigirPapel(...PAPEIS_TRATATIVA));

  r.get('/zonas/:id/versoes', async (req, res) => {
    const id = idZona(req.params.id);
    const versoes = await banco.zoneVersion.findMany({
      where: { zoneId: id }, orderBy: { version: 'desc' },
      include: { createdBy: { select: { id: true, name: true } }, rules: { where: { required: true }, select: { epiType: { select: { code: true } } } } },
    });
    if (!versoes.length) throw new ErroHttp(404, 'NOT_FOUND');
    res.json(versoes.map((v): VersaoZona => ({
      version: v.version, name: v.name, severity: v.severity, restricted: v.restricted, polygonXZ: v.polygonXZ as VersaoZona['polygonXZ'],
      requiredEpi: v.rules.map((g) => g.epiType.code as CodigoEpi).sort(), createdAt: v.createdAt.toISOString(), createdBy: v.createdBy,
    })));
  });

  r.post('/zonas', async (req, res) => {
    const z = validar(PedidoSalvarZona, req.body);
    const id = await banco.$transaction(async (tx) => {
      const area = await conferirPiso(tx, z.polygonXZ);
      const id = await proximoId(tx);
      await tx.zone.create({
        data: { id, siteId: area.siteId, areaId: area.id, name: z.name, severity: z.severity, restricted: z.restricted, polygonXZ: z.polygonXZ, version: 1 },
      });
      await novaVersao(tx, req, id, 1, z);
      await auditar(tx, req.usuario!.id, 'ZONE_CREATE', 'Zone', id, { versao: 1, nome: z.name });
      return id;
    }, { isolationLevel: 'Serializable' });
    res.status(201).json(await publicar(id));
  });

  r.put('/zonas/:id', async (req, res) => {
    const id = idZona(req.params.id);
    const { versaoBase, ...z } = validar(PedidoAtualizarZona, req.body);
    await banco.$transaction(async (tx) => {
      await conferirPiso(tx, z.polygonXZ);
      const versao = versaoBase + 1;
      // Atualização condicional: só grava se ninguém salvou depois que o editor abriu a zona.
      const { count } = await tx.zone.updateMany({
        where: { id, version: versaoBase },
        data: { name: z.name, severity: z.severity, restricted: z.restricted, polygonXZ: z.polygonXZ, version: versao },
      });
      if (!count) {
        const atual = await tx.zone.findUnique({ where: { id }, select: { version: true } });
        if (!atual) throw new ErroHttp(404, 'NOT_FOUND');
        throw new ErroHttp(409, 'ZONE_VERSION_CONFLICT', { versaoAtual: atual.version });
      }
      await novaVersao(tx, req, id, versao, z);
      await auditar(tx, req.usuario!.id, 'ZONE_UPDATE', 'Zone', id, { de: versaoBase, para: versao });
    });
    res.json(await publicar(id));
  });

  r.patch('/zonas/:id', async (req, res) => {
    const id = idZona(req.params.id);
    const { active, versaoBase } = validar(PedidoAtivarZona, req.body);
    await banco.$transaction(async (tx) => {
      const { count } = await tx.zone.updateMany({ where: { id, version: versaoBase }, data: { active } });
      if (!count) {
        const atual = await tx.zone.findUnique({ where: { id }, select: { version: true } });
        if (!atual) throw new ErroHttp(404, 'NOT_FOUND');
        throw new ErroHttp(409, 'ZONE_VERSION_CONFLICT', { versaoAtual: atual.version });
      }
      await auditar(tx, req.usuario!.id, active ? 'ZONE_ACTIVATE' : 'ZONE_DEACTIVATE', 'Zone', id, { versao: versaoBase });
    });
    res.json(await publicar(id));
  });

  return r;
}

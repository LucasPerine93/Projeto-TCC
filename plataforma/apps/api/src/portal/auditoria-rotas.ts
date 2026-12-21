import type { PaginaAuditoria } from '@sst/contracts';
import { Router } from 'express';
import { z } from 'zod';
import type { Banco } from '../banco.ts';
import { validar } from '../validar.ts';
import { exigirPapel } from './sessao.ts';

const Filtro = z.object({
  acao: z.string().regex(/^[A-Z_]{2,40}$/).optional(),
  cursor: z.string().regex(/^\d+$/).optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
});

export function rotasAuditoria(banco: Banco) {
  const r = Router();
  r.get('/auditoria', exigirPapel('ADMIN'), async (req, res) => {
    const f = validar(Filtro, req.query);
    const linhas = await banco.auditLog.findMany({
      where: { ...(f.acao && { action: f.acao }), ...(f.cursor && { id: { lt: BigInt(f.cursor) } }) },
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { id: 'desc' },
      take: f.limite + 1,
    });
    const pagina: PaginaAuditoria = {
      itens: linhas.slice(0, f.limite).map((l) => ({
        id: String(l.id), action: l.action, entity: l.entity, entityId: l.entityId, createdAt: l.createdAt.toISOString(), usuario: l.user, metadata: l.metadata,
      })),
      proximoCursor: linhas.length > f.limite ? String(linhas[f.limite - 1]!.id) : null,
    };
    res.json(pagina);
  });
  return r;
}

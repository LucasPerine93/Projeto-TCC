import { FiltroEventos, PAPEIS_TRATATIVA, PedidoRevisao, type EventoDetalhe, type Evidencia, type PaginaEventos } from '@sst/contracts';
import { Router } from 'express';
import type { z } from 'zod';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import type { Prisma } from '../gerado/prisma/client.ts';
import { validar } from '../validar.ts';
import { auditar } from './auditoria.ts';
import { INCLUIR_RESUMO, resumoEvento } from './projecao.ts';
import { exigirPapel } from './sessao.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const idValido = (id: unknown) => {
  if (typeof id !== 'string') throw new ErroHttp(404, 'NOT_FOUND');
  if (!UUID.test(id)) throw new ErroHttp(404, 'NOT_FOUND');
  return id.toLowerCase();
};

export function filtroPrisma(f: z.infer<typeof FiltroEventos>): Prisma.DetectionEventWhereInput {
  return {
    ...((f.de || f.ate) && { capturedAt: { ...(f.de && { gte: new Date(f.de) }), ...(f.ate && { lte: new Date(f.ate) }) } }),
    ...(f.zona && { zoneId: f.zona }),
    ...(f.tipo && { eventType: { in: f.tipo } }),
    ...(f.dispositivo && { deviceId: f.dispositivo }),
    ...(f.estado && { OR: [{ helmet: f.estado }, { vest: f.estado }] }),
    ...(f.incidente === 'com' && { incidentId: { not: null } }),
    ...(f.incidente === 'sem' && { incidentId: null }),
  };
}

export const ORDEM_EVENTOS = [{ capturedAt: 'desc' }, { eventId: 'desc' }] satisfies Prisma.DetectionEventOrderByWithRelationInput[];

export function rotasEventos(banco: Banco) {
  const r = Router();

  r.get('/eventos', async (req, res) => {
    const f = validar(FiltroEventos, req.query);
    const linhas = await banco.detectionEvent.findMany({
      where: filtroPrisma(f),
      include: INCLUIR_RESUMO,
      orderBy: ORDEM_EVENTOS,
      take: f.limite + 1,
      ...(f.cursor && { cursor: { eventId: f.cursor }, skip: 1 }),
    });
    const pagina: PaginaEventos = {
      itens: linhas.slice(0, f.limite).map(resumoEvento),
      proximoCursor: linhas.length > f.limite ? linhas[f.limite - 1]!.eventId : null,
    };
    res.json(pagina);
  });

  r.get('/eventos/:id', async (req, res) => {
    const id = idValido(req.params.id);
    const e = await banco.detectionEvent.findUnique({
      where: { eventId: id },
      include: { ...INCLUIR_RESUMO, review: { include: { user: { select: { name: true } } } } },
    });
    if (!e) throw new ErroHttp(404, 'NOT_FOUND');
    // A cadeia: o evento de origem (se este for um encerramento) e os encerramentos que apontam para ele.
    const relacionados = await banco.detectionEvent.findMany({
      where: { OR: [{ relatedEventId: id }, ...(e.relatedEventId ? [{ eventId: e.relatedEventId }] : [])] },
      include: INCLUIR_RESUMO,
      orderBy: { capturedAt: 'asc' },
    });
    const detalhe: EventoDetalhe = {
      ...resumoEvento({ ...e, review: e.review && { reason: e.review.reason } }),
      trackRef: e.trackRef,
      modelVersion: e.modelVersion,
      homographyVersion: e.homographyVersion,
      confidence: { person: e.personConfidence, helmet: e.helmetConfidence, vest: e.vestConfidence },
      review: e.review && { reason: e.review.reason, note: e.review.note, reviewedBy: e.review.user.name, createdAt: e.review.createdAt.toISOString() },
      relacionados: relacionados.map(resumoEvento),
      temEvidencia: e.evidenceSha256 !== null,
    };
    res.json(detalhe);
  });

  // Evidência: só papéis de tratativa, e todo acesso (inclusive o negado) vai para a auditoria.
  r.get('/eventos/:id/evidencia', async (req, res) => {
    const id = idValido(req.params.id);
    const u = req.usuario!;
    if (!PAPEIS_TRATATIVA.includes(u.role)) {
      await auditar(banco, u.id, 'EVIDENCE_DENIED', 'DetectionEvent', id);
      throw new ErroHttp(403, 'FORBIDDEN');
    }
    const e = await banco.detectionEvent.findUnique({ where: { eventId: id } });
    if (!e) throw new ErroHttp(404, 'NOT_FOUND');
    await auditar(banco, u.id, 'EVIDENCE_VIEW', 'DetectionEvent', id);
    const evidencia: Evidencia = {
      eventId: e.eventId, evidenceSha256: e.evidenceSha256, modelVersion: e.modelVersion, homographyVersion: e.homographyVersion,
      confidence: { person: e.personConfidence, helmet: e.helmetConfidence, vest: e.vestConfidence },
    };
    res.set('Cache-Control', 'no-store').json(evidencia);
  });

  r.put('/eventos/:id/revisao', exigirPapel(...PAPEIS_TRATATIVA), async (req, res) => {
    const id = idValido(req.params.id);
    const { reason, note } = validar(PedidoRevisao, req.body);
    if (!(await banco.detectionEvent.count({ where: { eventId: id } }))) throw new ErroHttp(404, 'NOT_FOUND');
    const dados = { reason, note: note || null, reviewedBy: req.usuario!.id };
    await banco.$transaction(async (tx) => {
      await tx.eventReview.upsert({ where: { eventId: id }, create: { eventId: id, ...dados }, update: dados });
      await auditar(tx, req.usuario!.id, 'EVENT_REVIEW', 'DetectionEvent', id, { reason });
    });
    res.status(204).end();
  });

  r.delete('/eventos/:id/revisao', exigirPapel(...PAPEIS_TRATATIVA), async (req, res) => {
    const id = idValido(req.params.id);
    const { count } = await banco.eventReview.deleteMany({ where: { eventId: id } });
    if (count) await auditar(banco, req.usuario!.id, 'EVENT_REVIEW_REMOVE', 'DetectionEvent', id);
    res.status(204).end();
  });

  return r;
}

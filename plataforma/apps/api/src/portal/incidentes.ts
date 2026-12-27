import {
  PAPEIS_TRATATIVA, PedidoAtualizarAcao, PedidoAtualizarIncidente, PedidoCriarAcao, PedidoCriarIncidente, PedidoVincularEventos,
  StatusIncidente, type IncidenteDetalhe, type IncidenteResumo, type Severidade,
} from '@sst/contracts';
import { Router } from 'express';
import { z } from 'zod';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import type { Prisma } from '../gerado/prisma/client.ts';
import type { Barramento } from '../tempo-real/barramento.ts';
import { validar } from '../validar.ts';
import { auditar } from './auditoria.ts';
import { travarRegistros } from './casos.ts';
import { idValido } from './eventos.ts';
import { INCLUIR_RESUMO, iso, resumoEvento } from './projecao.ts';
import { exigirPapel } from './sessao.ts';

const PESO: Record<Severidade, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };
const USUARIO = { select: { id: true, name: true, role: true } } as const;

const INCLUIR_INCIDENTE = {
  assignedTo: USUARIO,
  firstEvent: { select: { zone: { select: { id: true, name: true } } } },
  actions: { select: { status: true } },
  _count: { select: { events: true } },
} satisfies Prisma.IncidentInclude;

type IncidenteComResumo = Prisma.IncidentGetPayload<{ include: typeof INCLUIR_INCIDENTE }>;

function resumoIncidente(i: IncidenteComResumo, agora = new Date()): IncidenteResumo {
  return {
    id: i.id,
    title: i.title,
    status: i.status,
    severity: i.severity,
    openedAt: i.openedAt.toISOString(),
    dueAt: iso(i.dueAt),
    closedAt: iso(i.closedAt),
    atrasado: i.status !== 'CLOSED' && i.dueAt !== null && i.dueAt < agora,
    assignedTo: i.assignedTo,
    zona: i.firstEvent.zone,
    eventos: i._count.events,
    acoes: { total: i.actions.length, pendentes: i.actions.filter((a) => a.status === 'PENDING').length },
  };
}

export async function exigirUsuarioAtivo(banco: Banco, id: string | null | undefined) {
  if (!id) return;
  if (!(await banco.user.count({ where: { id, active: true } }))) throw new ErroHttp(422, 'USER_UNKNOWN');
}

/** Vincula eventos livres a um incidente. Se algum já tiver outro incidente ou for de um caso resolvido, nada é alterado. */
async function vincular(tx: Prisma.TransactionClient, incidentId: string, eventIds: string[]) {
  const ids = [...new Set(eventIds.map((e) => e.toLowerCase()))];
  // Travados antes de ler: duas pessoas ao mesmo tempo não conseguem prender o mesmo registro a duas tratativas.
  const encontrados = await travarRegistros(tx, ids);
  const faltando = ids.filter((id) => !encontrados.some((e) => e.eventId === id));
  if (faltando.length) throw new ErroHttp(422, 'EVENT_UNKNOWN', faltando);
  const ocupados = encontrados.filter((e) => (e.incidentId ? e.incidentId !== incidentId : e.resolutionId !== null)).map((e) => e.eventId);
  if (ocupados.length) throw new ErroHttp(409, 'EVENT_ALREADY_LINKED', ocupados);
  await tx.detectionEvent.updateMany({ where: { eventId: { in: ids }, incidentId: null }, data: { incidentId } });
  return ids;
}

export function rotasIncidentes(banco: Banco, barramento: Barramento) {
  const r = Router();
  r.use(['/incidentes', '/acoes', '/usuarios'], exigirPapel(...PAPEIS_TRATATIVA));

  const avisar = (id: string) => barramento.publicar({ tipo: 'incidente', dados: { id } });

  r.get('/usuarios', async (_req, res) => {
    res.json(await banco.user.findMany({ where: { active: true }, select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } }));
  });

  r.get('/incidentes', async (req, res) => {
    const { status } = validar(z.object({ status: StatusIncidente.optional() }), req.query);
    const linhas = await banco.incident.findMany({
      where: status ? { status } : {},
      include: INCLUIR_INCIDENTE,
      orderBy: [{ openedAt: 'desc' }],
      take: 500,
    });
    res.json(linhas.map((i) => resumoIncidente(i)));
  });

  r.get('/incidentes/:id', async (req, res) => {
    const id = idValido(req.params.id);
    const i = await banco.incident.findUnique({
      where: { id },
      include: {
        ...INCLUIR_INCIDENTE,
        events: { include: INCLUIR_RESUMO, orderBy: { capturedAt: 'asc' } },
        actions: { include: { owner: USUARIO }, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!i) throw new ErroHttp(404, 'NOT_FOUND');
    const historico = await banco.auditLog.findMany({
      where: { OR: [{ entity: 'Incident', entityId: id }, { entity: 'CorrectiveAction', entityId: { in: i.actions.map((a) => a.id) } }] },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const detalhe: IncidenteDetalhe = {
      ...resumoIncidente(i),
      firstEventId: i.firstEventId,
      eventosLista: i.events.map(resumoEvento),
      acoesLista: i.actions.map((a) => ({
        id: a.id, kind: a.kind, description: a.description, status: a.status, dueAt: iso(a.dueAt),
        createdAt: a.createdAt.toISOString(), completedAt: iso(a.completedAt), owner: a.owner,
      })),
      historico: historico.map((h) => ({ id: String(h.id), action: h.action, createdAt: h.createdAt.toISOString(), usuario: h.user?.name ?? null, metadata: h.metadata })),
    };
    res.json(detalhe);
  });

  r.post('/incidentes', async (req, res) => {
    const p = validar(PedidoCriarIncidente, req.body);
    await exigirUsuarioAtivo(banco, p.assignedToId);
    const ids = [...new Set(p.eventIds.map((e) => e.toLowerCase()))];
    const eventos = await banco.detectionEvent.findMany({
      where: { eventId: { in: ids } },
      select: { eventId: true, capturedAt: true, zone: { select: { severity: true } } },
      orderBy: { capturedAt: 'asc' },
    });
    if (eventos.length !== ids.length) throw new ErroHttp(422, 'EVENT_UNKNOWN', ids.filter((id) => !eventos.some((e) => e.eventId === id)));
    // Severidade inicial = a da zona mais severa entre os eventos; sem zona, média.
    const severity = eventos.reduce<Severidade>((m, e) => (e.zone && PESO[e.zone.severity] > PESO[m] ? e.zone.severity : m), eventos.some((e) => e.zone) ? 'LOW' : 'MEDIUM');
    const criado = await banco.$transaction(async (tx) => {
      const jaAbre = await tx.incident.findUnique({ where: { firstEventId: eventos[0]!.eventId }, select: { id: true } });
      if (jaAbre) throw new ErroHttp(409, 'EVENT_ALREADY_LINKED', [eventos[0]!.eventId]);
      const i = await tx.incident.create({
        data: {
          title: p.title, severity, firstEventId: eventos[0]!.eventId,
          assignedToId: p.assignedToId ?? null, dueAt: p.dueAt ? new Date(p.dueAt) : null,
          status: p.assignedToId ? 'IN_PROGRESS' : 'OPEN',
        },
      });
      await vincular(tx, i.id, ids);
      await auditar(tx, req.usuario!.id, 'INCIDENT_CREATE', 'Incident', i.id, { eventos: ids.length, severity });
      return i;
    });
    avisar(criado.id);
    res.status(201).json({ id: criado.id });
  });

  r.patch('/incidentes/:id', async (req, res) => {
    const id = idValido(req.params.id);
    const p = validar(PedidoAtualizarIncidente, req.body);
    await exigirUsuarioAtivo(banco, p.assignedToId);
    await banco.$transaction(async (tx) => {
      const atual = await tx.incident.findUnique({ where: { id }, include: { actions: { select: { status: true } } } });
      if (!atual) throw new ErroHttp(404, 'NOT_FOUND');
      // Encerrar exige que nenhuma ação corretiva esteja pendente.
      if (p.status === 'CLOSED' && atual.actions.some((a) => a.status === 'PENDING')) throw new ErroHttp(409, 'ACTIONS_PENDING');
      const data: Prisma.IncidentUncheckedUpdateInput = {
        ...(p.title !== undefined && { title: p.title }),
        ...(p.assignedToId !== undefined && { assignedToId: p.assignedToId }),
        ...(p.dueAt !== undefined && { dueAt: p.dueAt ? new Date(p.dueAt) : null }),
        ...(p.status !== undefined && { status: p.status, closedAt: p.status === 'CLOSED' ? (atual.closedAt ?? new Date()) : null }),
      };
      await tx.incident.update({ where: { id }, data });
      await auditar(tx, req.usuario!.id, 'INCIDENT_UPDATE', 'Incident', id, p as Prisma.InputJsonValue);
    });
    avisar(id);
    res.status(204).end();
  });

  r.post('/incidentes/:id/eventos', async (req, res) => {
    const id = idValido(req.params.id);
    const { eventIds } = validar(PedidoVincularEventos, req.body);
    await banco.$transaction(async (tx) => {
      const atual = await tx.incident.findUnique({ where: { id }, select: { status: true } });
      if (!atual) throw new ErroHttp(404, 'NOT_FOUND');
      if (atual.status === 'CLOSED') throw new ErroHttp(409, 'INCIDENT_CLOSED');
      const ids = await vincular(tx, id, eventIds);
      await auditar(tx, req.usuario!.id, 'INCIDENT_LINK_EVENTS', 'Incident', id, { eventos: ids.length });
    });
    avisar(id);
    res.status(204).end();
  });

  r.post('/incidentes/:id/acoes', async (req, res) => {
    const id = idValido(req.params.id);
    const p = validar(PedidoCriarAcao, req.body);
    await exigirUsuarioAtivo(banco, p.ownerId);
    const acao = await banco.$transaction(async (tx) => {
      const atual = await tx.incident.findUnique({ where: { id }, select: { status: true } });
      if (!atual) throw new ErroHttp(404, 'NOT_FOUND');
      if (atual.status === 'CLOSED') throw new ErroHttp(409, 'INCIDENT_CLOSED');
      const a = await tx.correctiveAction.create({
        data: { incidentId: id, kind: p.kind, description: p.description, ownerId: p.ownerId, dueAt: p.dueAt ? new Date(p.dueAt) : null },
      });
      if (atual.status === 'OPEN') await tx.incident.update({ where: { id }, data: { status: 'IN_PROGRESS' } });
      await auditar(tx, req.usuario!.id, 'ACTION_CREATE', 'CorrectiveAction', a.id, { incidentId: id, kind: p.kind });
      return a;
    });
    avisar(id);
    res.status(201).json({ id: acao.id });
  });

  r.patch('/acoes/:id', async (req, res) => {
    const id = idValido(req.params.id);
    const { status } = validar(PedidoAtualizarAcao, req.body);
    const acao = await banco.$transaction(async (tx) => {
      const atual = await tx.correctiveAction.findUnique({ where: { id }, include: { incident: { select: { status: true } } } });
      if (!atual) throw new ErroHttp(404, 'NOT_FOUND');
      if (atual.incident.status === 'CLOSED') throw new ErroHttp(409, 'INCIDENT_CLOSED');
      await tx.correctiveAction.update({ where: { id }, data: { status, completedAt: status === 'DONE' ? new Date() : null } });
      await auditar(tx, req.usuario!.id, 'ACTION_UPDATE', 'CorrectiveAction', id, { incidentId: atual.incidentId, status });
      return atual;
    });
    avisar(acao.incidentId);
    res.status(204).end();
  });

  return r;
}

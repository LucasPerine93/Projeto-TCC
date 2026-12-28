import {
  DURACAO_MAX_CASO_MIN, epiNoCaso, FiltroCasos, horaLocal, inicioDoDia, intervaloDoPeriodo, PAPEIS_TRATATIVA, PedidoResolverCaso, ROTULO_TIPO, somarDias, TIPOS_OCORRENCIA, turnoDaHora,
  type CasoDetalhe, type CasoJaResolvido, type CasoResumo, type CodigoEpi, type ContornoZona, type EpiAssessment, type ListaCasos, type MotivoRevisao, type RegistroCaso,
  type RespostaResolucao, type SituacaoCaso, type Turno,
} from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import { Prisma } from '../gerado/prisma/client.ts';
import type { CaseOutcome } from '../gerado/prisma/enums.ts';
import type { Barramento } from '../tempo-real/barramento.ts';
import { validar } from '../validar.ts';
import { valorFixo } from './ajustes.ts';
import { auditar } from './auditoria.ts';
import { idValido } from './eventos.ts';
import { exigirUsuarioAtivo } from './incidentes.ts';
import { lerPeriodo } from './indicadores.ts';
import { exigirPapel } from './sessao.ts';

const MIN = 60_000;
type Cliente = Banco | Prisma.TransactionClient;

export type Registro = {
  eventId: string; deviceId: string; eventType: CasoResumo['eventType']; capturedAt: Date; fim: Date | null;
  zoneId: string | null; zoneVersion: number | null; x: number | null; z: number | null; helmet: EpiAssessment; vest: EpiAssessment;
  trackRef: string | null; incidentId: string | null; resolutionId: string | null; motivo: MotivoRevisao | null;
};

const lerLinhas = (banco: Cliente, onde: Prisma.Sql) => banco.$queryRaw<Registro[]>`
  SELECT e."eventId", e."deviceId", e."eventType"::text AS "eventType", e."capturedAt", f.fim, e."zoneId", e."zoneVersion",
    e."xMeters" AS x, e."zMeters" AS z, e.helmet::text AS helmet, e.vest::text AS vest, e."trackRef", e."incidentId", e."resolutionId", r.reason::text AS motivo
  FROM "DetectionEvent" e
  LEFT JOIN "EventReview" r ON r."eventId" = e."eventId"
  LEFT JOIN LATERAL (SELECT min(f."capturedAt") AS fim FROM "DetectionEvent" f WHERE f."relatedEventId" = e."eventId" AND f."eventType" = 'EVENT_RESOLVED') f ON true
  WHERE e."eventType"::text = ANY(${[...TIPOS_OCORRENCIA]}) AND ${onde}
  ORDER BY e."capturedAt", e."eventId"`;

/**
 * Ocorrências do primeiro ao último dia local tocados pelo período. Os dias entram inteiros porque um caso começa do zero à
 * meia-noite: assim ele sai igual em "Hoje", em "7 dias" e na tela do caso.
 */
export async function lerRegistros(banco: Cliente, de: Date, ate: Date, zona?: string): Promise<Registro[]> {
  const inicio = new Date(inicioDoDia(horaLocal(de).dia));
  const fim = new Date(inicioDoDia(somarDias(horaLocal(ate.getTime() - 1).dia, 1)));
  const daZona = zona ? Prisma.sql`AND e."zoneId" = ${zona}` : Prisma.empty;
  const linhas = await lerLinhas(banco, Prisma.sql`e."capturedAt" >= ${inicio} AND e."capturedAt" < ${fim} ${daZona}`);
  // Uma tratativa aberta pela lista de registros pode juntar registros de dias diferentes. O grupo dela não pode mudar com o período.
  const abertasPorFora = [...new Set(linhas.filter((l) => l.incidentId && !l.resolutionId).map((l) => l.incidentId!))];
  if (!abertasPorFora.length) return linhas;
  const deFora = await lerLinhas(banco, Prisma.sql`e."incidentId" = ANY(${abertasPorFora}::uuid[]) AND e."resolutionId" IS NULL
    AND (e."capturedAt" < ${inicio} OR e."capturedAt" >= ${fim}) ${daZona}`);
  return [...linhas, ...deFora].sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime() || a.eventId.localeCompare(b.eventId));
}

/**
 * Junta registros em casos (D-78). Entra no caso o registro da mesma placa, zona, tipo e dia que começa até `minutos` depois do
 * fim do anterior (ou do começo dele, se o fim não foi registrado), sem o caso passar de 60 minutos.
 *
 * O que já foi resolvido sai da conta antes: cada resolução é um grupo fechado (D-79). Por isso um registro atrasado ou outro
 * agrupamento nunca muda um caso resolvido; o registro novo vira um caso novo, para alguém olhar.
 */
export function agruparRegistros(registros: readonly Registro[], minutos: number): Registro[][] {
  const congelados = new Map<string, Registro[]>();
  const livres = new Map<string, { registros: Registro[]; ate: number }>();
  const casos: Registro[][] = [];
  for (const r of registros) {
    const trava = r.resolutionId ?? (r.incidentId && `${r.incidentId}|${r.deviceId}|${r.zoneId}|${r.eventType}`);
    if (trava) {
      const grupo = congelados.get(trava);
      if (grupo) grupo.push(r);
      else {
        const novo = [r];
        congelados.set(trava, novo);
        casos.push(novo);
      }
      continue;
    }
    const inicio = r.capturedAt.getTime();
    const chave = `${r.deviceId}|${r.zoneId}|${r.eventType}|${horaLocal(inicio).dia}`;
    const aberto = livres.get(chave);
    const fim = Math.max(inicio, r.fim?.getTime() ?? 0);
    if (aberto && inicio <= aberto.ate + minutos * MIN && inicio - aberto.registros[0]!.capturedAt.getTime() <= DURACAO_MAX_CASO_MIN * MIN) {
      aberto.registros.push(r);
      aberto.ate = Math.max(aberto.ate, fim);
    } else {
      const novo = { registros: [r], ate: fim };
      livres.set(chave, novo);
      casos.push(novo.registros);
    }
  }
  return casos;
}

export const SITUACAO: Record<CaseOutcome, SituacaoCaso> = { TREATED: 'TRATATIVA', LOGGED: 'REGISTRADO', FALSE_DETECTION: 'DETECCAO_ERRADA' };
type Detalhado = CasoDetalhe & { inicioMs: number };

/** Completa os grupos com nome da zona, EPI exigido na versão da época e quem resolveu. */
async function detalhar(banco: Banco, grupos: readonly Registro[][]): Promise<Detalhado[]> {
  const todos = grupos.flat();
  const resolucoesIds = [...new Set(todos.flatMap((r) => (r.resolutionId ? [r.resolutionId] : [])))];
  const [zonas, dispositivos, versoes, resolucoes] = await Promise.all([
    banco.zone.findMany({ select: { id: true, name: true } }),
    banco.device.findMany({ select: { id: true, simulated: true } }),
    banco.zoneVersion.findMany({
      where: { zoneId: { in: [...new Set(todos.flatMap((r) => r.zoneId ?? []))] } },
      select: { zoneId: true, version: true, restricted: true, polygonXZ: true, rules: { where: { required: true }, select: { epiType: { select: { code: true } } } } },
    }),
    banco.caseResolution.findMany({ where: { id: { in: resolucoesIds } }, include: { resolvedBy: { select: { name: true } } } }),
  ]);
  const nomeZona = new Map(zonas.map((z) => [z.id, z.name]));
  const simulado = new Map(dispositivos.map((d) => [d.id, d.simulated]));
  const resolucaoDe = new Map(resolucoes.map((r) => [r.id, r]));
  // O EPI exigido e o contorno são os da versão da zona que valia no registro.
  const versaoDe = new Map(versoes.map((v) => [`${v.zoneId}|${v.version}`, {
    requiredEpi: v.rules.map((g) => g.epiType.code as CodigoEpi).sort(), zona: { polygonXZ: v.polygonXZ as ContornoZona['polygonXZ'], restricted: v.restricted },
  }]));

  return grupos.map((grupo) => {
    const primeiro = grupo[0]!;
    const lista = grupo.map((r): RegistroCaso => ({
      eventId: r.eventId, capturedAt: r.capturedAt.toISOString(), fim: r.fim && new Date(Math.max(r.fim.getTime(), r.capturedAt.getTime())).toISOString(),
      position: r.x !== null && r.z !== null ? { x: r.x, z: r.z } : null, ppe: { helmet: r.helmet, vest: r.vest }, trackRef: r.trackRef, zoneVersion: r.zoneVersion,
      ...(versaoDe.get(`${r.zoneId}|${r.zoneVersion}`) ?? { requiredEpi: [], zona: null }), review: r.motivo && { reason: r.motivo },
    }));
    const faltando = (r: RegistroCaso) => r.requiredEpi.filter((e) => (e === 'HELMET' ? r.ppe.helmet : r.ppe.vest) === 'NOT_DETECTED').length;
    const quadro = lista.reduce((melhor, r) => (faltando(r) > faltando(melhor) ? r : melhor));
    const semFim = lista.filter((r) => !r.fim).length;
    const fimMs = semFim ? null : Math.max(...lista.map((r) => Date.parse(r.fim!)));
    const inicioMs = primeiro.capturedAt.getTime();
    const resolucao = primeiro.resolutionId ? resolucaoDe.get(primeiro.resolutionId)! : null;
    const epi = (codigo: CodigoEpi, campo: 'helmet' | 'vest') => epiNoCaso(lista.filter((r) => r.requiredEpi.includes(codigo)).map((r) => r.ppe[campo]));
    return {
      id: primeiro.eventId, eventType: primeiro.eventType, deviceId: primeiro.deviceId, simulado: simulado.get(primeiro.deviceId) ?? false,
      zone: primeiro.zoneId ? { id: primeiro.zoneId, name: nomeZona.get(primeiro.zoneId) ?? primeiro.zoneId } : null,
      inicio: primeiro.capturedAt.toISOString(), inicioMs, fim: fimMs === null ? null : new Date(fimMs).toISOString(), duracaoS: fimMs === null ? null : Math.round((fimMs - inicioMs) / 1000),
      registros: lista.length, semFim, tempoSomadoS: Math.round(lista.reduce((s, r) => s + (r.fim ? Date.parse(r.fim) - Date.parse(r.capturedAt) : 0), 0) / 1000),
      epi: { helmet: epi('HELMET', 'helmet'), vest: epi('VEST', 'vest') },
      quadro: { eventId: quadro.eventId, position: quadro.position, ppe: quadro.ppe, requiredEpi: quadro.requiredEpi, zona: quadro.zona },
      situacao: resolucao ? SITUACAO[resolucao.outcome]
        : primeiro.incidentId ? 'TRATATIVA'
        : lista.every((r) => r.review) ? 'DETECCAO_ERRADA' // todos marcados um a um, sem passar pela tela do caso
        : 'REVISAR',
      resolucao: resolucao && { id: resolucao.id, por: resolucao.resolvedBy.name, em: resolucao.resolvedAt.toISOString() },
      incidentId: primeiro.incidentId, registrosLista: lista, rastros: new Set(grupo.map((r) => r.trackRef ?? r.eventId)).size,
    };
  });
}

const resumir = ({ registrosLista: _l, rastros: _r, inicioMs: _i, ...c }: Detalhado): CasoResumo => c;
/** Zona de risco primeiro, depois mais registros, depois o mais recente. */
const ORDEM = (a: Detalhado, b: Detalhado) =>
  Number(b.eventType === 'ZONE_INTRUSION') - Number(a.eventType === 'ZONE_INTRUSION') || b.registros - a.registros || b.inicioMs - a.inicioMs;

export type FiltroLeitura = { zona?: string | undefined; turno?: Turno | undefined };
/** Casos que começam no período (e no turno), em ordem de revisão, e quantas ocorrências aconteceram nele. */
export async function lerCasos(banco: Banco, de: Date, ate: Date, { zona, turno }: FiltroLeitura = {}) {
  const [registros, minutos] = await Promise.all([lerRegistros(banco, de, ate, zona), valorFixo(banco, 'agruparMin')]);
  const dentro = (t: Date) => t >= de && t < ate && (!turno || turnoDaHora(horaLocal(t).hora) === turno);
  const casos = (await detalhar(banco, agruparRegistros(registros, minutos).filter((g) => dentro(g[0]!.capturedAt)))).sort(ORDEM);
  return { casos: casos.map(resumir), ocorrencias: registros.filter((r) => dentro(r.capturedAt)) };
}

async function casoDoRegistro(banco: Banco, eventId: string): Promise<Detalhado> {
  const e = await banco.detectionEvent.findUnique({ where: { eventId }, select: { capturedAt: true, eventType: true, zoneId: true } });
  if (!e || !(TIPOS_OCORRENCIA as readonly string[]).includes(e.eventType)) throw new ErroHttp(404, 'NOT_FOUND');
  const registros = await lerRegistros(banco, e.capturedAt, new Date(e.capturedAt.getTime() + 1), e.zoneId ?? undefined);
  const grupo = agruparRegistros(registros, await valorFixo(banco, 'agruparMin')).find((g) => g.some((r) => r.eventId === eventId))!;
  return (await detalhar(banco, [grupo]))[0]!;
}

/** O aviso que a segunda pessoa recebe quando alguém resolveu primeiro. */
async function jaResolvido(banco: Cliente, r: { resolutionId: string | null; incidentId: string | null }): Promise<ErroHttp> {
  const res = r.resolutionId ? await banco.caseResolution.findUnique({ where: { id: r.resolutionId }, include: { resolvedBy: { select: { name: true } } } }) : null;
  const detalhe: CasoJaResolvido = { por: res?.resolvedBy.name ?? null, em: res?.resolvedAt.toISOString() ?? null, situacao: res ? SITUACAO[res.outcome] : 'TRATATIVA' };
  return new ErroHttp(409, 'CASE_ALREADY_RESOLVED', detalhe);
}

/**
 * Trava os registros, sempre na mesma ordem. Quem chegar em segundo espera a primeira gravação terminar e só então lê: vê o
 * registro já preso e para, sem gravar nada.
 */
export const travarRegistros = (tx: Prisma.TransactionClient, ids: string[]) => tx.$queryRaw<{ eventId: string; incidentId: string | null; resolutionId: string | null }[]>`
  SELECT "eventId", "incidentId", "resolutionId" FROM "DetectionEvent" WHERE "eventId" = ANY(${ids}::uuid[]) ORDER BY "eventId" FOR UPDATE`;

const quando = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function rotasCasos(banco: Banco, barramento: Barramento) {
  const r = Router();

  r.get('/casos', async (req, res) => {
    const f = validar(FiltroCasos, req.query);
    const { de, ate } = f.periodo ? intervaloDoPeriodo(f.periodo, new Date()) : lerPeriodo(req.query);
    const { casos } = await lerCasos(banco, de, ate, f);
    const lista: ListaCasos = {
      periodo: { de: de.toISOString(), ate: ate.toISOString() },
      total: casos.length, paraRevisar: casos.filter((c) => c.situacao === 'REVISAR').length,
      // O que falta revisar vem antes: se o limite cortar, corta o que já foi resolvido.
      itens: (f.situacao ? casos.filter((c) => c.situacao === f.situacao) : [...casos.filter((c) => c.situacao === 'REVISAR'), ...casos.filter((c) => c.situacao !== 'REVISAR')]).slice(0, f.limite),
    };
    res.json(lista);
  });

  r.get('/casos/:eventId', async (req, res) => {
    const { inicioMs: _, ...caso } = await casoDoRegistro(banco, idValido(req.params.eventId));
    res.json(caso satisfies CasoDetalhe);
  });

  r.post('/casos/:eventId/resolver', exigirPapel(...PAPEIS_TRATATIVA), async (req, res) => {
    const eventId = idValido(req.params.eventId);
    const p = validar(PedidoResolverCaso, req.body);
    const u = req.usuario!;
    const caso = await casoDoRegistro(banco, eventId);
    if (caso.resolucao || caso.incidentId) throw await jaResolvido(banco, { resolutionId: caso.resolucao?.id ?? null, incidentId: caso.incidentId });
    // Só o que a pessoa viu, e só se ainda for um caso só. Registro que chegou depois fica de fora e vira um caso novo.
    const doCaso = new Map(caso.registrosLista.map((x) => [x.eventId, x]));
    if (!p.eventIds.includes(eventId) || !p.eventIds.every((id) => doCaso.has(id))) throw new ErroHttp(409, 'CASE_CHANGED');
    if (p.desfecho === 'TRATATIVA') await exigirUsuarioAtivo(banco, p.acao.ownerId);
    const primeiro = caso.registrosLista.find((x) => p.eventIds.includes(x.eventId))!;

    const resposta = await banco.$transaction(async (tx): Promise<RespostaResolucao> => {
      const presos = (await travarRegistros(tx, p.eventIds)).find((x) => x.resolutionId || x.incidentId);
      if (presos) throw await jaResolvido(tx, presos);
      const outcome = ({ TRATATIVA: 'TREATED', REGISTRO: 'LOGGED', DETECCAO_ERRADA: 'FALSE_DETECTION' } as const)[p.desfecho];
      let incidentId: string | null = null;
      if (p.desfecho === 'TRATATIVA') {
        const prazo = await valorFixo(tx, 'prazoTratativaDias');
        const dueAt = p.acao.dueAt === undefined ? new Date(inicioDoDia(somarDias(horaLocal(new Date()).dia, prazo + 1)) - 1000) : p.acao.dueAt && new Date(p.acao.dueAt);
        const zona = caso.zone && (await tx.zone.findUnique({ where: { id: caso.zone.id }, select: { severity: true } }));
        const i = await tx.incident.create({
          data: {
            title: `${ROTULO_TIPO[caso.eventType]}${caso.zone ? `, ${caso.zone.name}` : ''}, ${quando.format(new Date(primeiro.capturedAt)).replace(', ', ' ')}`.slice(0, 120),
            severity: zona?.severity ?? 'MEDIUM', firstEventId: primeiro.eventId, assignedToId: p.acao.ownerId, dueAt, status: 'IN_PROGRESS',
          },
        });
        incidentId = i.id;
        const a = await tx.correctiveAction.create({ data: { incidentId, kind: p.acao.kind, description: p.acao.description, ownerId: p.acao.ownerId, dueAt } });
        await auditar(tx, u.id, 'INCIDENT_CREATE', 'Incident', incidentId, { eventos: p.eventIds.length, severity: i.severity });
        await auditar(tx, u.id, 'ACTION_CREATE', 'CorrectiveAction', a.id, { incidentId, kind: p.acao.kind });
      }
      const nova = await tx.caseResolution.create({ data: { outcome, incidentId, eventCount: p.eventIds.length, note: p.note || null, resolvedById: u.id } });
      const { count } = await tx.detectionEvent.updateMany({
        where: { eventId: { in: p.eventIds }, resolutionId: null, incidentId: null }, data: { resolutionId: nova.id, incidentId },
      });
      if (count !== p.eventIds.length) throw new ErroHttp(409, 'CASE_CHANGED');
      if (p.desfecho === 'DETECCAO_ERRADA') {
        // Quem já tinha sido marcado um a um fica com a marcação original, e desfazer não a apaga.
        await tx.eventReview.createMany({
          data: p.eventIds.map((id) => ({ eventId: id, reason: p.reason, note: p.note || null, reviewedBy: u.id, resolutionId: nova.id })), skipDuplicates: true,
        });
      }
      await auditar(tx, u.id, 'CASE_RESOLVE', 'CaseResolution', nova.id, { desfecho: p.desfecho, eventos: p.eventIds, ...(incidentId && { incidentId }) });
      return { resolucaoId: nova.id, incidentId };
    });
    barramento.publicar({ tipo: 'caso', dados: { eventId } });
    if (resposta.incidentId) barramento.publicar({ tipo: 'incidente', dados: { id: resposta.incidentId } });
    res.status(201).json(resposta);
  });

  r.post('/resolucoes/:id/desfazer', exigirPapel(...PAPEIS_TRATATIVA), async (req, res) => {
    const id = idValido(req.params.id);
    const u = req.usuario!;
    const eventos = await banco.$transaction(async (tx) => {
      const [atual] = await tx.$queryRaw<{ incidentId: string | null; undoneAt: Date | null; outcome: CaseOutcome }[]>`
        SELECT "incidentId", "undoneAt", outcome::text AS outcome FROM "CaseResolution" WHERE id = ${id}::uuid FOR UPDATE`;
      if (!atual) throw new ErroHttp(404, 'NOT_FOUND');
      if (atual.undoneAt) throw new ErroHttp(409, 'ALREADY_UNDONE');
      const presos = (await tx.detectionEvent.findMany({ where: { resolutionId: id }, select: { eventId: true } })).map((e) => e.eventId);
      if (atual.incidentId) {
        await tx.$queryRaw`SELECT id FROM "Incident" WHERE id = ${atual.incidentId}::uuid FOR UPDATE`;
        // As ações também são travadas: quem estiver mexendo em uma termina antes, e a contagem abaixo enxerga a mudança.
        const acoes = (await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "CorrectiveAction" WHERE "incidentId" = ${atual.incidentId}::uuid FOR UPDATE`).map((a) => a.id);
        // Toda mudança em tratativa passa pela auditoria. Se há mais que a abertura, alguém já trabalhou nela: não se apaga.
        const mexidas = await tx.auditLog.count({
          where: { action: { notIn: ['INCIDENT_CREATE'] }, OR: [{ entity: 'Incident', entityId: atual.incidentId }, { entity: 'CorrectiveAction', entityId: { in: acoes }, action: { not: 'ACTION_CREATE' } }] },
        });
        if (mexidas > 0 || acoes.length !== 1) throw new ErroHttp(409, 'INCIDENT_CHANGED');
      }
      await tx.eventReview.deleteMany({ where: { resolutionId: id } });
      await tx.detectionEvent.updateMany({ where: { resolutionId: id }, data: { resolutionId: null, incidentId: null } });
      await tx.caseResolution.update({ where: { id }, data: { undoneAt: new Date(), undoneById: u.id } });
      if (atual.incidentId) {
        await tx.correctiveAction.deleteMany({ where: { incidentId: atual.incidentId } });
        await tx.incident.delete({ where: { id: atual.incidentId } });
      }
      await auditar(tx, u.id, 'CASE_UNDO', 'CaseResolution', id, { desfecho: atual.outcome, eventos: presos, ...(atual.incidentId && { incidentId: atual.incidentId }) });
      return presos;
    });
    if (eventos[0]) barramento.publicar({ tipo: 'caso', dados: { eventId: eventos[0] } });
    res.status(204).end();
  });

  return r;
}

import { z } from 'zod';
import { EpiAssessment, InstanteUtc, ZoneId, type EstadosEpi } from './comum.ts';
import { EventType } from './evento.ts';
import type { LoteRastroPortal, ZonaPlanta } from './gemeo.ts';
import type { ParcelaRisco } from './risco.ts';
import { IDS_TURNO, type Turno } from './turnos.ts';
import { Severidade } from './zona.ts';

// Contrato do portal autenticado (/api/v1/auth e /api/v1/portal). A API valida os pedidos com estes
// schemas e a web usa os mesmos tipos, para as duas pontas nunca divergirem.

export const Papel = z.enum(['ADMIN', 'TECNICO_SST', 'OPERADOR']);
export type Papel = z.infer<typeof Papel>;
export const StatusIncidente = z.enum(['OPEN', 'IN_PROGRESS', 'CLOSED']);
export type StatusIncidente = z.infer<typeof StatusIncidente>;
export const TipoAcao = z.enum(['GUIDANCE', 'INSPECTION', 'MAINTENANCE', 'TRAINING', 'OTHER']);
export type TipoAcao = z.infer<typeof TipoAcao>;
export const StatusAcao = z.enum(['PENDING', 'DONE', 'CANCELLED']);
export type StatusAcao = z.infer<typeof StatusAcao>;
/** Motivos de "detecção incorreta" da seção 3.6.6 do TCC. */
export const MotivoRevisao = z.enum(['OCCLUSION', 'WRONG_ASSOCIATION', 'REFLECTION', 'SIMILAR_CLOTHING', 'OTHER']);
export type MotivoRevisao = z.infer<typeof MotivoRevisao>;

/** Papéis que podem ver evidências, tratar incidentes e exportar relatórios. */
export const PAPEIS_TRATATIVA: readonly Papel[] = ['TECNICO_SST', 'ADMIN'];

/**
 * Tipos que contam como ocorrência: EPI faltando ou presença em zona de risco. "Sem verificação" (INDETERMINATE) é um número
 * próprio, não uma ocorrência (D-77). EVENT_RESOLVED só fecha uma ocorrência anterior.
 */
export const TIPOS_OCORRENCIA = ['PPE_MISSING', 'ZONE_INTRUSION'] as const satisfies readonly EventType[];

// ---------- Pedidos ----------

export const PedidoLogin = z.object({ email: z.email().max(200), senha: z.string().min(1).max(200) });

/** Filtros da linha do tempo e do CSV. Datas em UTC; `estado` casa com qualquer EPI nesse estado. */
export const FiltroEventos = z.object({
  de: InstanteUtc.optional(),
  ate: InstanteUtc.optional(),
  zona: z.string().max(16).optional(),
  tipo: z.string().optional().transform((s, ctx) => {
    if (!s) return undefined;
    const r = z.array(EventType).safeParse(s.split(','));
    if (!r.success) {
      ctx.addIssue({ code: 'custom', message: 'tipo inválido' });
      return z.NEVER;
    }
    return r.data;
  }),
  dispositivo: z.string().max(64).optional(),
  estado: EpiAssessment.optional(),
  incidente: z.enum(['com', 'sem']).optional(),
  cursor: z.uuid().optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
});
export type FiltroEventos = z.input<typeof FiltroEventos>;

export const Periodo = z.object({ de: InstanteUtc.optional(), ate: InstanteUtc.optional() });

export const PedidoRevisao = z.object({ reason: MotivoRevisao, note: z.string().trim().max(500).optional() });

const Uuid = z.uuid();
const DataLimite = InstanteUtc.nullable().optional();
export const PedidoCriarIncidente = z.object({
  title: z.string().trim().min(3).max(120),
  eventIds: z.array(Uuid).min(1).max(50),
  assignedToId: Uuid.nullable().optional(),
  dueAt: DataLimite,
});
export const PedidoAtualizarIncidente = z
  .object({ title: z.string().trim().min(3).max(120), status: StatusIncidente, assignedToId: Uuid.nullable(), dueAt: InstanteUtc.nullable() })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Nada para alterar.');
export const PedidoVincularEventos = z.object({ eventIds: z.array(Uuid).min(1).max(50) });
export const PedidoCriarAcao = z.object({
  kind: TipoAcao,
  description: z.string().trim().min(3).max(500),
  ownerId: Uuid,
  dueAt: DataLimite,
});
export const PedidoAtualizarAcao = z.object({ status: StatusAcao });

// ---------- Respostas ----------

export type Usuario = { id: string; name: string; email: string; role: Papel };
export type UsuarioResumo = { id: string; name: string; role: Papel };

export type EventoResumo = {
  eventId: string;
  eventType: EventType;
  capturedAt: string;
  receivedAt: string;
  deviceId: string;
  simulado: boolean;
  zone: { id: string; name: string; version: number | null; severity: z.infer<typeof Severidade> } | null;
  position: { x: number; z: number } | null;
  ppe: EstadosEpi;
  incidentId: string | null;
  relatedEventId: string | null;
  review: { reason: MotivoRevisao } | null;
};

export type EventoDetalhe = EventoResumo & {
  trackRef: string | null;
  modelVersion: string | null;
  homographyVersion: number | null;
  confidence: { person: number | null; helmet: number | null; vest: number | null };
  review: { reason: MotivoRevisao; note: string | null; reviewedBy: string; createdAt: string } | null;
  relacionados: EventoResumo[];
  /** Só diz se existe evidência; o conteúdo exige papel autorizado e passa pela auditoria. */
  temEvidencia: boolean;
};

export type Evidencia = {
  eventId: string;
  evidenceSha256: string | null;
  modelVersion: string | null;
  homographyVersion: number | null;
  confidence: { person: number | null; helmet: number | null; vest: number | null };
};

export type PaginaEventos = { itens: EventoResumo[]; proximoCursor: string | null };

export type MetricaDispositivo = {
  capturedAt: string; cpuPct: number; tempC: number | null; ramUsedGiB: number; diskFreeGiB: number; fps: number | null; outboxPending: number;
};
export type DispositivoSaude = {
  id: string;
  name: string;
  simulado: boolean;
  online: boolean;
  lastSeenAt: string | null;
  firmwareVersion: string | null;
  modelVersion: string | null;
  ultimaMetrica: MetricaDispositivo | null;
};

export type Indicadores = {
  periodo: { de: string; ate: string };
  /** Verdadeiro se algum dado do período veio de dispositivo simulado. */
  simulado: boolean;
  distribuicao: { tipo: (typeof TIPOS_OCORRENCIA)[number]; n: number; pct: number | null }[];
  ocorrencias: number;
  conformidade: {
    amostras: number; conformes: number; indeterminadas: number;
    /** TC = conformes / (amostras − indeterminadas); null sem amostra verificável. */
    tc: number | null;
    taxaIndeterminacao: number | null;
    porZona: { zoneId: string; nome: string; amostras: number; conformes: number; indeterminadas: number; tc: number | null; ocorrencias: number }[];
  };
  horasObservadas: number;
  ocorrenciasPorHora: number | null;
  resposta: { incidentes: number; medianaAberturaMin: number | null; encerrados: number; medianaEncerramentoMin: number | null };
  /** Série por hora (até 3 dias) ou por dia, no fuso do site. */
  granularidade: 'hora' | 'dia';
  serie: { inicio: string; ocorrencias: number; tc: number | null }[];
};

/** Segundos somados. `null` é "sem dado" (a placa não mandou nada); zero é "a placa olhou e não havia ninguém em risco". */
export type MedidaRisco = {
  /** Tempo em que a placa mandou dados, contado uma vez por minuto. */
  observadoS: number;
  riscoS: number | null;
  /** Somam exatamente `riscoS`. */
  parcelas: Record<ParcelaRisco, number> | null;
  /** Tempo sem verificação, dentro e fora de zona de risco. A parte de dentro já está em `parcelas.unverifiedInRiskZone`. */
  semVerificacaoS: number | null;
  /** Tempo somado das pessoas nas zonas monitoradas: base da proporção sem verificação. */
  pessoasS: number | null;
};
export const FiltroRisco = Periodo.extend({ zona: ZoneId.optional(), turno: z.enum(IDS_TURNO as [Turno, ...Turno[]]).optional() });
export type TempoEmRisco = {
  periodo: { de: string; ate: string };
  fuso: string;
  simulado: boolean;
  total: MedidaRisco;
  porZona: (MedidaRisco & { zoneId: string; nome: string })[];
  porTurno: (MedidaRisco & { turno: Turno })[];
  /** Dias e horas locais, sem buracos: o que não tem dado vem com `riscoS` nulo. */
  porDia: (MedidaRisco & { dia: string })[];
  porHora: (MedidaRisco & { dia: string; hora: number })[];
};

export type VisaoGeral = {
  dispositivos: DispositivoSaude[];
  recentes: EventoResumo[];
  indicadores: Indicadores;
  incidentes: { abertos: number; atrasados: number };
};

export type IncidenteResumo = {
  id: string;
  title: string;
  status: StatusIncidente;
  severity: z.infer<typeof Severidade>;
  openedAt: string;
  dueAt: string | null;
  closedAt: string | null;
  atrasado: boolean;
  assignedTo: UsuarioResumo | null;
  zona: { id: string; name: string } | null;
  eventos: number;
  acoes: { total: number; pendentes: number };
};

export type Acao = {
  id: string; kind: TipoAcao; description: string; status: StatusAcao; dueAt: string | null;
  createdAt: string; completedAt: string | null; owner: UsuarioResumo;
};
export type RegistroHistorico = { id: string; action: string; createdAt: string; usuario: string | null; metadata: unknown };
export type IncidenteDetalhe = IncidenteResumo & { firstEventId: string; eventosLista: EventoResumo[]; acoesLista: Acao[]; historico: RegistroHistorico[] };

export type RegistroAuditoria = {
  id: string; action: string; entity: string; entityId: string | null; createdAt: string; usuario: UsuarioResumo | null; metadata: unknown;
};
export type PaginaAuditoria = { itens: RegistroAuditoria[]; proximoCursor: string | null };

/** Mensagens do canal de tempo real (SSE). Nunca carregam evidência. */
export type MensagemTempoReal =
  | { tipo: 'evento'; dados: EventoResumo }
  | { tipo: 'dispositivo'; dados: DispositivoSaude }
  | { tipo: 'incidente'; dados: { id: string } }
  | { tipo: 'caso'; dados: { eventId: string } }
  | { tipo: 'rastro'; dados: LoteRastroPortal }
  | { tipo: 'zona'; dados: ZonaPlanta };


export type ErroApi = { error: string; detail?: unknown };

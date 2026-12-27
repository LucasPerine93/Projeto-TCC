import { z } from 'zod';
import { InstanteUtc, ZoneId, type EpiAssessment, type EstadosEpi } from './comum.ts';
import type { EventType } from './evento.ts';
import { MotivoRevisao, Periodo, TipoAcao } from './portal.ts';
import { IDS_TURNO, type Turno } from './turnos.ts';
import type { CodigoEpi } from './zona.ts';

// Casos (D-78): registros seguidos da mesma placa, na mesma zona e do mesmo tipo. Calculados na leitura, nunca gravados.

/** Um caso nunca passa disso, mesmo com registros sem parar. */
export const DURACAO_MAX_CASO_MIN = 60;
export const MAX_REGISTROS_CASO = 500;

export type SituacaoCaso = 'REVISAR' | 'TRATATIVA' | 'REGISTRADO' | 'DETECCAO_ERRADA';
/** Resumo de um EPI no caso inteiro: basta um registro sem ele para o caso ser "sem". */
export type EstadoEpiCaso = 'SEM' | 'SEM_VERIFICACAO' | 'COM' | 'NAO_EXIGIDO';

export type RegistroCaso = {
  eventId: string;
  capturedAt: string;
  /** Quando a condição acabou. Nulo = fim não registrado. */
  fim: string | null;
  position: { x: number; z: number } | null;
  ppe: EstadosEpi;
  trackRef: string | null;
  zoneVersion: number | null;
  requiredEpi: CodigoEpi[];
  review: { reason: MotivoRevisao } | null;
};

export type CasoResumo = {
  /** Primeiro registro do caso. Serve de endereço: qualquer registro dele abre o mesmo caso. */
  id: string;
  eventType: Extract<EventType, 'PPE_MISSING' | 'ZONE_INTRUSION'>;
  zone: { id: string; name: string } | null;
  deviceId: string;
  simulado: boolean;
  inicio: string;
  /** Do primeiro registro ao último fim conhecido. Nulos quando algum registro não tem fim: nada é inventado. */
  fim: string | null;
  duracaoS: number | null;
  registros: number;
  semFim: number;
  /** Soma do tempo de cada registro com fim. É menor que a duração quando a pessoa entra e sai. */
  tempoSomadoS: number;
  epi: { helmet: EstadoEpiCaso; vest: EstadoEpiCaso };
  /** O registro que representa o caso na miniatura: o que tem mais EPI faltando; no empate, o primeiro. */
  quadro: Pick<RegistroCaso, 'eventId' | 'position' | 'ppe' | 'requiredEpi'>;
  situacao: SituacaoCaso;
  resolucao: { id: string; por: string; em: string } | null;
  incidentId: string | null;
};
/** `rastros` não é o número de pessoas: a mesma pessoa pode ter vários rastros. */
export type CasoDetalhe = CasoResumo & { registrosLista: RegistroCaso[]; rastros: number };
export type ListaCasos = { total: number; paraRevisar: number; itens: CasoResumo[] };

export const FiltroCasos = Periodo.extend({
  zona: ZoneId.optional(),
  turno: z.enum(IDS_TURNO as [Turno, ...Turno[]]).optional(),
  situacao: z.enum(['REVISAR', 'TRATATIVA', 'REGISTRADO', 'DETECCAO_ERRADA']).optional(),
  limite: z.coerce.number().int().min(1).max(500).default(100),
});

const eventIds = z.array(z.uuid()).min(1).max(MAX_REGISTROS_CASO).transform((l) => [...new Set(l.map((id) => id.toLowerCase()))]);
const note = z.string().trim().max(500).optional();
/** `eventIds` são os registros que a pessoa viu: o que chegou depois não é resolvido sem ninguém olhar. */
export const PedidoResolverCaso = z.discriminatedUnion('desfecho', [
  z.object({
    desfecho: z.literal('TRATATIVA'), eventIds, note,
    acao: z.object({ kind: TipoAcao, description: z.string().trim().min(3).max(500), ownerId: z.uuid(), dueAt: InstanteUtc.nullable().optional() }),
  }),
  z.object({ desfecho: z.literal('REGISTRO'), eventIds, note }),
  z.object({ desfecho: z.literal('DETECCAO_ERRADA'), eventIds, note, reason: MotivoRevisao }),
]);
export type PedidoResolverCaso = z.input<typeof PedidoResolverCaso>;
export type RespostaResolucao = { resolucaoId: string; incidentId: string | null };
/** Detalhe do 409 CASE_ALREADY_RESOLVED: é o aviso que a segunda pessoa recebe. */
export type CasoJaResolvido = { por: string | null; em: string | null; situacao: SituacaoCaso };

export const estadoEpiCaso = (estados: readonly EpiAssessment[]): EstadoEpiCaso =>
  estados.length === 0 ? 'NAO_EXIGIDO' : estados.includes('NOT_DETECTED') ? 'SEM' : estados.includes('UNKNOWN') ? 'SEM_VERIFICACAO' : 'COM';

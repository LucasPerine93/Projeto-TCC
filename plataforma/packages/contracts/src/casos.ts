import { z } from 'zod';
import { InstanteUtc, ZoneId, type EpiAssessment, type EstadosEpi } from './comum.ts';
import type { EventType } from './evento.ts';
import { PERIODOS_PAINEL } from './painel.ts';
import { MotivoRevisao, Periodo, TipoAcao } from './portal.ts';
import { horaLocal, IDS_TURNO, turnoDaHora, type Turno } from './turnos.ts';
import type { CodigoEpi } from './zona.ts';

// Casos (D-78): registros seguidos da mesma placa, na mesma zona e do mesmo tipo. Calculados na leitura, nunca gravados.

/** Um caso nunca passa disso, mesmo com registros sem parar. */
export const DURACAO_MAX_CASO_MIN = 60;
export const MAX_REGISTROS_CASO = 500;

export type SituacaoCaso = 'REVISAR' | 'TRATATIVA' | 'REGISTRADO' | 'DETECCAO_ERRADA';
/** Resumo de um EPI no caso inteiro: basta um registro sem ele para o caso ser "sem". */
export type EstadoEpiCaso = 'SEM' | 'SEM_VERIFICACAO' | 'COM' | 'NAO_EXIGIDO';
/** Em quantos registros o EPI faltou ou não deu para ver, entre os que o exigiam. Sem isso, a tabela e o quadro de um registro parecem discordar. */
export type EpiNoCaso = { estado: EstadoEpiCaso; exigido: number; faltou: number; semVerificacao: number };

export type ContornoZona = { polygonXZ: { x: number; z: number }[]; restricted: boolean };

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
  /** Contorno da zona na versão que valia na hora do registro: editar a zona depois não muda o desenho (D-91). Nulo se a versão não foi gravada. */
  zona: ContornoZona | null;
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
  epi: { helmet: EpiNoCaso; vest: EpiNoCaso };
  /** O registro que representa o caso na miniatura: o que tem mais EPI faltando; no empate, o primeiro. */
  quadro: Pick<RegistroCaso, 'eventId' | 'position' | 'ppe' | 'requiredEpi' | 'zona'>;
  situacao: SituacaoCaso;
  resolucao: { id: string; por: string; em: string } | null;
  incidentId: string | null;
};
/** `rastros` não é o número de pessoas: a mesma pessoa pode ter vários rastros. */
export type CasoDetalhe = CasoResumo & { registrosLista: RegistroCaso[]; rastros: number };
export type ListaCasos = { periodo: { de: string; ate: string }; total: number; paraRevisar: number; itens: CasoResumo[] };

export const FiltroCasos = Periodo.extend({
  /** Os mesmos períodos do Painel, calculados no servidor. Quando vem, `de` e `ate` são ignorados. */
  periodo: z.enum(PERIODOS_PAINEL).optional(),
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

export type AcaoSugerida = { kind: z.infer<typeof TipoAcao>; descricao: string };
const EQUIPE: Record<Turno, string> = { manha: 'Conversar com a equipe da manhã', tarde: 'Conversar com a equipe da tarde', fora: 'Conversar com quem estava no local' };
/**
 * Tabela fixa de sugestões, por tipo de caso e EPI que faltou na zona. Não é IA nem recomendação do sistema: são as duas
 * ações mais comuns, para não começar do campo vazio. A pessoa escolhe ou escreve outra.
 */
export function acoesSugeridas(c: Pick<CasoResumo, 'eventType' | 'epi' | 'inicio'>): AcaoSugerida[] {
  const conversa: AcaoSugerida = { kind: 'GUIDANCE', descricao: EQUIPE[turnoDaHora(horaLocal(new Date(c.inicio)).hora)] };
  if (c.eventType === 'ZONE_INTRUSION') return [{ kind: 'MAINTENANCE', descricao: 'Refazer a marcação do piso' }, conversa];
  const [capacete, colete] = [c.epi.helmet.faltou > 0, c.epi.vest.faltou > 0];
  const falta = capacete && colete ? 'capacete e colete disponíveis' : capacete ? 'capacete disponível' : 'colete disponível';
  return [{ kind: 'INSPECTION', descricao: `Conferir se há ${falta} no local` }, conversa];
}

/** `estados`: um por registro em que a zona exigia o EPI. */
export function epiNoCaso(estados: readonly EpiAssessment[]): EpiNoCaso {
  const contar = (e: EpiAssessment) => estados.filter((x) => x === e).length;
  const [faltou, semVerificacao] = [contar('NOT_DETECTED'), contar('UNKNOWN')];
  return { estado: !estados.length ? 'NAO_EXIGIDO' : faltou ? 'SEM' : semVerificacao ? 'SEM_VERIFICACAO' : 'COM', exigido: estados.length, faltou, semVerificacao };
}

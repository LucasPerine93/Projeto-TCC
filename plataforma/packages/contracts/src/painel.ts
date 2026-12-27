import { z } from 'zod';
import type { CasoResumo } from './casos.ts';
import { ZoneId } from './comum.ts';
import type { MapaCalor } from './gemeo.ts';
import type { UsuarioResumo } from './portal.ts';
import { horaLocal, IDS_TURNO, inicioDoDia, somarDias, type Turno } from './turnos.ts';

// Painel (D-82): um pedido só, com todos os números da tela calculados no mesmo instante e com os mesmos filtros.

export const PERIODOS_PAINEL = ['hoje', 'ontem', '7d', '30d'] as const;
export type PeriodoPainel = (typeof PERIODOS_PAINEL)[number];
/** Os últimos `dias` dias inteiros no fuso do site, contando o de hoje, até agora. */
export function intervaloDe(dias: number, agora: Date) {
  const hoje = horaLocal(agora).dia;
  return { dias, de: new Date(inicioDoDia(somarDias(hoje, 1 - dias))), ate: agora };
}
/** Dias inteiros no fuso do site, até agora. "Ontem" é o dia fechado. */
export function intervaloDoPeriodo(periodo: PeriodoPainel, agora: Date) {
  const hoje = horaLocal(agora).dia;
  const dias = { hoje: 1, ontem: 1, '7d': 7, '30d': 30 }[periodo];
  const ultimoDia = periodo === 'ontem' ? somarDias(hoje, -1) : hoje;
  return { dias, ultimoDia, de: new Date(inicioDoDia(somarDias(ultimoDia, 1 - dias))), ate: periodo === 'ontem' ? new Date(inicioDoDia(hoje)) : agora };
}
export const COMPARACOES = ['semana', 'ontem', 'media30'] as const;
export type Comparacao = (typeof COMPARACOES)[number];
export const FiltroPainel = z.object({
  periodo: z.enum(PERIODOS_PAINEL).default('hoje'),
  turno: z.enum(IDS_TURNO as [Turno, ...Turno[]]).optional(),
  zona: ZoneId.optional(),
  /** Só vale para um dia. Em 7 e 30 dias a comparação é sempre com o período anterior, nos mesmos dias da semana. */
  comparar: z.enum(COMPARACOES).default('semana'),
});
export type FiltroPainel = z.input<typeof FiltroPainel>;

/** Abaixo disso, um dos lados ficou tempo demais sem dado para a comparação valer. */
export const MINIMO_OBSERVADO = 0.8;
/** A média de 30 dias precisa de pelo menos estes dias comparáveis. */
export const MINIMO_DIAS_MEDIA = 3;

/** Um número e o mesmo número no período comparado. `antes` nulo = sem comparação. */
export type Comparado = { valor: number | null; antes: number | null };
export type Painel = {
  agora: string;
  periodo: { tipo: PeriodoPainel; de: string; ate: string; dias: number };
  comparacao: {
    tipo: Comparacao | 'periodo-anterior';
    /** Dia ou período comparado, no fuso do site. Nulo na média. */
    de: string | null;
    ate: string | null;
    /** Dias que entraram na conta. */
    dias: number;
    /** Falso = "sem comparação": um dos lados tem menos de 80% do tempo observado do outro. */
    valida: boolean;
  };
  simulado: boolean;
  observadoS: number;
  risco: Comparado & {
    /** Meta que valia no dia, em segundos. Nula sem meta, em período de vários dias e com filtro de zona ou de turno. */
    metaS: number | null;
    /** Só é verdadeiro quando existe meta e ela foi passada. */
    acimaDaMeta: boolean;
  };
  ocorrencias: Comparado & { casos: number };
  /** Parcela (0 a 1) do tempo com gente em zona monitorada. */
  semVerificacao: Comparado & { avisoAcimaDe: number; aviso: boolean; piorZona: { nome: string; parcela: number } | null };
  casos: { paraRevisar: number; total: number; porZona: { zoneId: string; nome: string; n: number }[]; itens: CasoResumo[] };
  /** Nulo para quem não trata ocorrências. */
  tratativas: { abertas: number; vencidas: number; itens: TratativaPainel[] } | null;
  mapa: MapaCalor;
  /** Horas do dia com algum dado em qualquer dos lados, somadas no período. */
  porHora: { hora: number; riscoS: number | null; antesS: number | null }[];
  porTurno: { turno: Turno; riscoS: number | null }[];
  porZona: { zoneId: string; nome: string; risco: Comparado; ocorrencias: number; semVerificacao: number | null }[];
};
export type TratativaPainel = {
  id: string; title: string;
  /** Descrição da próxima ação pendente, se houver. */
  acao: string | null;
  zona: { id: string; name: string } | null; responsavel: UsuarioResumo | null; dueAt: string | null; vencida: boolean;
};

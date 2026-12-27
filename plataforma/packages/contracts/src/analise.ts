import { z } from 'zod';
import { ZoneId } from './comum.ts';
import { intervaloDe } from './painel.ts';
import type { ParcelaRisco } from './risco.ts';
import { horaLocal, IDS_TURNO, turnoDaHora, type Turno } from './turnos.ts';

// Histórico de dias úteis (D-93): base da Análise e do bloco "minutos em risco por dia útil" do caso.

/** Dias úteis mostrados na tela do caso. */
export const DIAS_HISTORICO_ZONA = 14;
export type DiaMedido = {
  dia: string;
  /** Segundos em risco. Nulo = sem dado. */
  valor: number | null;
  /** Falso com menos de 70% do tempo normal observado: aparece listrado e fica fora das médias. */
  completo: boolean;
};
/** Ação corretiva concluída. A tela marca a data e diz "depois de", nunca que a ação causou a mudança. */
export type AcaoEncerrada = {
  id: string; incidentId: string; descricao: string; zona: { id: string; name: string } | null;
  criadaEm: string; em: string;
  /** Dia local em que fechou. */
  dia: string;
};
export const FiltroHistoricoZona = z.object({ zona: ZoneId });
/** `acoes` é nulo para quem não trata ocorrências. */
export type HistoricoZona = { zona: { id: string; name: string }; dias: DiaMedido[]; acoes: AcaoEncerrada[] | null; montado: boolean };

export const DIAS_ANALISE = { '7d': 7, '30d': 30, '90d': 90 } as const;
export const PERIODOS_ANALISE = Object.keys(DIAS_ANALISE) as [PeriodoAnalise, ...PeriodoAnalise[]];
export type PeriodoAnalise = keyof typeof DIAS_ANALISE;
export const MEDIDAS_ANALISE = ['risco', 'ocorrencias'] as const;
/** Tudo na tela segue esta medida: segundos em risco ou número de ocorrências. */
export type MedidaAnalise = (typeof MEDIDAS_ANALISE)[number];
export const FiltroAnalise = z.object({
  periodo: z.enum(PERIODOS_ANALISE).default('30d'),
  medir: z.enum(MEDIDAS_ANALISE).default('risco'),
  turno: z.enum(IDS_TURNO as [Turno, ...Turno[]]).optional(),
  zona: ZoneId.optional(),
});
export type FiltroAnalise = z.input<typeof FiltroAnalise>;
export const intervaloDaAnalise = (periodo: PeriodoAnalise, agora: Date) => intervaloDe(DIAS_ANALISE[periodo], agora);

/** Dias úteis olhados de cada lado de uma ação, e quantos deles precisam estar completos para comparar. */
export const DIAS_ANTES_DEPOIS = 7;
export const MINIMO_ANTES_DEPOIS = 3;
export type LadoDaAcao = {
  /** Primeiro e último dia útil da janela. Nulos quando ainda não passou nenhum. */
  de: string | null; ate: string | null;
  /** Dias úteis da janela que já passaram, e quantos deles a placa viu o bastante. */
  dias: number; completos: number;
  /** Média por dia útil completo. Nula sem nenhum. */
  media: number | null;
};
export type MudancaDepoisDaAcao = AcaoEncerrada & {
  antes: LadoDaAcao; depois: LadoDaAcao;
  /** Nulo = dá para comparar. */
  semComparacao: 'POUCOS_DIAS' | 'PLACA_PARADA' | null;
};
export type DiaAnalise = DiaMedido & {
  util: boolean;
  /** Parte do dia na zona em destaque. */
  destaque: number | null;
  /** Meta que valia no dia. Nula sem meta, com filtro de zona ou turno, e ao medir ocorrências. */
  meta: number | null;
};
export type Analise = {
  agora: string;
  periodo: { tipo: PeriodoAnalise; de: string; ate: string; dias: number };
  medir: MedidaAnalise;
  simulado: boolean;
  /** Os dados e o efeito das ações foram escritos à mão, para demonstração (D-83). */
  montado: boolean;
  /** Nulo = sem dado. As partes de cada gráfico somam este número. */
  total: number | null;
  /** Só dias úteis completos. */
  media: { valor: number; dias: number } | null;
  meta: { acima: number; de: number; atual: number | null } | null;
  porZona: { id: string; nome: string; valor: number | null }[];
  faixa: { hora: number; valor: number } | null;
  semVerificacao: { valor: number | null; avisoAcimaDe: number; aviso: boolean; piorZona: { nome: string; parcela: number } | null };
  /** Zona pintada mais forte no gráfico por dia: a do filtro, a da ação mais recente ou a de maior valor. */
  destaque: { id: string; nome: string } | null;
  /** Todos os dias do período. Fim de semana e feriado aparecem na tela só quando têm valor. */
  dias: DiaAnalise[];
  /** `semana`: 0 é domingo. Nulo = sem dado. */
  semanaHora: { semana: number; hora: number; valor: number | null }[];
  epi: { parcela: ParcelaRisco; valor: number }[] | null;
  /** Nulo para quem não trata ocorrências. */
  acoes: MudancaDepoisDaAcao[] | null;
};

// O que a tela da Análise e o PDF do período escrevem e desenham do mesmo jeito.

/** Por que não dá para comparar o antes e o depois, com os números que faltaram. */
export function motivoSemComparacao({ semComparacao, antes, depois }: Pick<MudancaDepoisDaAcao, 'semComparacao' | 'antes' | 'depois'>) {
  if (semComparacao === 'POUCOS_DIAS') return `Não dá para comparar: ${depois.dias === 0 ? 'nenhum dia útil' : depois.dias === 1 ? 'só 1 dia útil' : `só ${depois.dias} dias úteis`} depois da ação`;
  const [quando, l] = depois.completos < antes.completos ? ['depois', depois] as const : ['antes', antes] as const;
  return `Não dá para comparar: placa parada em ${l.dias - l.completos} dos ${l.dias} dias úteis ${quando}`;
}
/** Quanto a ação levou, em dias locais, de criada a concluída. */
export function fechouEm(a: Pick<AcaoEncerrada, 'dia' | 'criadaEm'>) {
  const n = Math.round((Date.parse(a.dia) - Date.parse(horaLocal(new Date(a.criadaEm)).dia)) / 86_400_000);
  return n <= 0 ? 'no mesmo dia' : n === 1 ? '1 dia' : `${n} dias`;
}
/** Fim de semana e feriado só aparecem quando têm valor: assim as barras somam o total. */
export const diasNoGrafico = (a: Analise) => a.dias.filter((d) => d.util || !!d.valor);
/** Até duas, as outras zonas vão pelo nome. Só as que têm valor aparecem no gráfico: sem nenhuma, não há o que nomear. */
export function nomeDasOutras(a: Pick<Analise, 'destaque' | 'porZona'>): string | null {
  if (!a.destaque) return a.porZona.length > 1 ? 'todas as zonas' : null;
  const nomes = a.porZona.filter((z) => z.id !== a.destaque?.id && z.valor).map((z) => z.nome);
  return nomes.length > 2 ? 'outras zonas' : nomes.join(' e ') || null;
}
/** Fora dos turnos e no fim de semana, só o que teve valor: a tabela continua somando o total. */
export function linhasDaSemana(a: Analise, turno?: string) {
  const com = (f: (c: Analise['semanaHora'][number]) => boolean) => a.semanaHora.some((c) => f(c) && c.valor);
  return {
    horas: Array.from({ length: 24 }, (_, h) => h).filter((h) => (turnoDaHora(h) !== 'fora' && (!turno || turnoDaHora(h) === turno)) || com((c) => c.hora === h)),
    semanas: [1, 2, 3, 4, 5, 6, 0].filter((s) => (s > 0 && s < 6) || com((c) => c.semana === s)),
  };
}
/** Passo do eixo: até três linhas acima do zero. */
export function passoDoEixo(maximo: number) {
  for (let b = 1; ; b *= 10) for (const m of [1, 2, 5]) if (b * m * 3 >= maximo) return b * m;
}

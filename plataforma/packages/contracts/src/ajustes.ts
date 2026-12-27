import { z } from 'zod';
import type { Papel } from './portal.ts';

// Ajustes gerais (valem para todos) e preferências (só para a pessoa). D-80 e D-81.

const TRATATIVA: readonly Papel[] = ['TECNICO_SST', 'ADMIN'];
/** `padrao: null` na meta quer dizer "sem meta": nesse caso nada na tela pode ficar vermelho por causa dela. */
export const AJUSTES = {
  metaRiscoMin: { padrao: null as number | null, min: 1, max: 480, papeis: TRATATIVA },
  verificacaoBaixaPct: { padrao: 10, min: 1, max: 50, papeis: TRATATIVA },
  prazoTratativaDias: { padrao: 5, min: 1, max: 60, papeis: TRATATIVA },
  agruparMin: { padrao: 5, min: 1, max: 30, papeis: ['ADMIN'] as readonly Papel[] },
} as const;
export type ChaveAjuste = keyof typeof AJUSTES;
export const CHAVES_AJUSTE = Object.keys(AJUSTES) as [ChaveAjuste, ...ChaveAjuste[]];
export const ChaveAjusteSchema = z.enum(CHAVES_AJUSTE);

/** `valor: null` volta ao padrão. */
export const PedidoAjuste = z.object({ valor: z.int().nullable() });
export const FiltroPrevia = z.object({ minutos: z.coerce.number().int().min(AJUSTES.agruparMin.min).max(AJUSTES.agruparMin.max) });

export type Ajuste = {
  valor: number | null;
  padrao: number | null;
  min: number;
  max: number;
  /** Quem está pedindo pode mudar. A API confere de novo ao gravar. */
  podeMudar: boolean;
  /** Mais recente primeiro. Vazio = nunca mudou. */
  historico: { valor: number | null; em: string; por: string }[];
};
export type Ajustes = Record<ChaveAjuste, Ajuste>;
export type PreviaAgrupamento = { minutos: number; registros: number; casos: number; casosAgora: number };

export const Tema = z.enum(['claro', 'escuro']);
export type Tema = z.infer<typeof Tema>;
/** Blocos que a pessoa pode ordenar ou esconder. Números do dia, falha da placa e o selo de dados simulados não entram aqui: ninguém esconde. */
export const BLOCOS_PAINEL = ['casos', 'mapa', 'hora', 'zonas', 'tratativas'] as const;
export type BlocoPainel = (typeof BLOCOS_PAINEL)[number];
export const Preferencias = z.object({
  tema: Tema,
  blocos: z.array(z.enum(BLOCOS_PAINEL)).max(BLOCOS_PAINEL.length).refine((l) => new Set(l).size === l.length, 'bloco repetido'),
});
export type Preferencias = z.infer<typeof Preferencias>;
export const PREFERENCIAS_PADRAO: Preferencias = { tema: 'claro', blocos: [...BLOCOS_PAINEL] };
export const PedidoPreferencias = Preferencias.partial().refine((o) => Object.keys(o).length > 0, 'Nada para alterar.');

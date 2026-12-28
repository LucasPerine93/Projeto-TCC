import { z } from 'zod';

// Formulário de interesse do site (POST /api/v1/interesse) e painel "Interessados" do portal, só para o admin.
// A web usa os mesmos limites para mostrar os erros antes do envio; a API valida de novo.

export const LIMITES_INTERESSE = { nome: 120, email: 254, empresa: 160, mensagem: 2000 } as const;

/** Versão do aviso de privacidade aceito. Mude quando o texto do aviso mudar. */
export const VERSAO_AVISO_INTERESSE = '2026-12-28';

/** Nome do campo-armadilha. Não usar nada que o navegador ou um gerenciador de senhas reconheça. */
export const CAMPO_ARMADILHA = 'cf_extra';

const texto = (max: number) => z.string().trim().min(1).max(max);

export const PedidoInteresse = z.object({
  nome: texto(LIMITES_INTERESSE.nome),
  email: z.string().trim().toLowerCase().max(LIMITES_INTERESSE.email).pipe(z.email()),
  empresa: z.string().trim().max(LIMITES_INTERESSE.empresa).optional().transform((s) => (s ? s : undefined)),
  mensagem: texto(LIMITES_INTERESSE.mensagem),
  /** Caixa de autorização: precisa vir marcada. */
  autorizacao: z.literal(true),
  /**
   * Campo-armadilha, escondido de pessoas. Se vier preenchido, a API responde como sucesso e não grava.
   * Nome sem significado de propósito: "site", "url" ou "website" seriam preenchidos pelo navegador.
   */
  [CAMPO_ARMADILHA]: z.string().max(500).optional(),
});
export type PedidoInteresse = z.input<typeof PedidoInteresse>;

export const StatusInteresse = z.enum(['NOVO', 'RESPONDIDO']);
export type StatusInteresse = z.infer<typeof StatusInteresse>;

export const PedidoStatusInteresse = z.object({ status: StatusInteresse });

export type InteressadoResumo = {
  id: string;
  createdAt: string;
  nome: string;
  empresa: string | null;
  /** Começo da mensagem, para a lista. */
  inicio: string;
  status: StatusInteresse;
};

export type InteressadoDetalhe = Omit<InteressadoResumo, 'inicio'> & {
  email: string;
  mensagem: string;
  respondidoEm: string | null;
  versaoAviso: string;
};

/** Tamanho do começo da mensagem mostrado na lista do painel. */
export const TAMANHO_INICIO_MENSAGEM = 90;

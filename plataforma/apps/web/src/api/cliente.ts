/** Erro de API com o código estável que o servidor devolve em { error }. */
export class ErroApi extends Error {
  constructor(readonly status: number, readonly codigo: string, readonly detalhe?: unknown) {
    super(codigo);
  }
}

const MENSAGENS: Record<string, string> = {
  INVALID_CREDENTIALS: 'E-mail ou senha não conferem.',
  RATE_LIMITED: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.',
  UNAUTHENTICATED: 'Sua sessão terminou. Entre de novo para continuar.',
  FORBIDDEN: 'Seu perfil não tem acesso a esta informação.',
  ORIGIN_REJECTED: 'Pedido recusado por segurança. Recarregue a página e tente de novo.',
  ACTIONS_PENDING: 'Conclua ou cancele as ações pendentes antes de encerrar a tratativa.',
  EVENT_ALREADY_LINKED: 'Um dos registros já está em outra tratativa.',
  CASE_ALREADY_RESOLVED: 'Outra pessoa já resolveu este caso. Nada foi gravado.',
  CASE_CHANGED: 'O caso mudou enquanto estava aberto. Abra de novo e confira os registros.',
  ALREADY_UNDONE: 'Esta resolução já foi desfeita.',
  INCIDENT_CHANGED: 'Alguém já trabalhou nesta tratativa. Cancele pela tela da tratativa.',
  SETTING_OUT_OF_RANGE: 'O valor está fora do limite permitido.',
  INCIDENT_CLOSED: 'A tratativa está encerrada. Reabra para fazer alterações.',
  USER_UNKNOWN: 'O responsável escolhido não está mais ativo.',
  EVENT_UNKNOWN: 'Um dos registros não foi encontrado.',
  PERIOD_INVALID: 'O início do período precisa ser anterior ao fim, em no máximo 92 dias.',
  SCHEMA_INVALID: 'Algum campo está fora do formato esperado.',
  NOT_FOUND: 'Não encontrado.',
  ZONE_VERSION_CONFLICT: 'Outra pessoa salvou esta zona enquanto você editava. Descarte e abra de novo para ver a versão atual.',
  ZONE_OUT_OF_FLOOR: 'Todos os vértices precisam ficar dentro do piso.',
  INTERNAL_ERROR: 'O servidor não respondeu como esperado. Tente de novo em instantes.',
  REDE: 'Sem conexão com o servidor. Os dados não foram atualizados.',
};

export function mensagemErro(e: unknown): string {
  // Detalhe em texto vem do servidor já em português e é mais preciso que a mensagem genérica (ex.: limite do replay).
  if (e instanceof ErroApi && e.codigo === 'PERIOD_INVALID' && typeof e.detalhe === 'string') return e.detalhe;
  if (e instanceof ErroApi) return MENSAGENS[e.codigo] ?? `Erro ${e.status} (${e.codigo}).`;
  return MENSAGENS.REDE!;
}

export async function api<T>(caminho: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...resto } = init;
  let r: Response;
  try {
    r = await fetch(`/api/v1${caminho}`, {
      credentials: 'same-origin',
      ...resto,
      headers: { Accept: 'application/json', ...(json !== undefined && { 'Content-Type': 'application/json' }), ...headers },
      ...(json !== undefined && { body: JSON.stringify(json) }),
    });
  } catch {
    throw new ErroApi(0, 'REDE');
  }
  if (r.status === 204) return undefined as T;
  const corpo = await r.json().catch(() => null);
  if (!r.ok) throw new ErroApi(r.status, corpo?.error ?? 'INTERNAL_ERROR', corpo?.detail);
  return corpo as T;
}

/** Monta a query string a partir de um objeto, ignorando vazios. */
export function consulta(params: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
}

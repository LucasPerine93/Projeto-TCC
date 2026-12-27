import type {
  Ajustes, Analise, ChaveAjuste, FiltroAnalise, PreviaAgrupamento, CasoDetalhe, HistoricoZona, PedidoResolverCaso, RespostaResolucao, BaseCalor, FiltroPainel, ListaCasos, SituacaoCaso, Gemeo, Painel, Preferencias, MapaCalor, PedidoAtualizarZona, PedidoSalvarZona, Replay, VersaoZona, ZonaPlanta,
  DispositivoSaude, EventoDetalhe, InteressadoDetalhe, InteressadoResumo, StatusInteresse, Evidencia, IncidenteDetalhe, IncidenteResumo, Indicadores, PaginaAuditoria, PaginaEventos, Planta,
  StatusIncidente, Usuario, UsuarioResumo,
} from '@sst/contracts';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, consulta, ErroApi } from './cliente.ts';

export type FiltroLista = Pick<FiltroPainel, 'periodo' | 'turno' | 'zona'> & { situacao?: SituacaoCaso | undefined };

export const chaves = {
  sessao: ['sessao'] as const,
  painel: (f: FiltroPainel) => ['painel', f] as const,
  casos: (f: FiltroLista) => ['casos', f] as const,
  caso: (id: string) => ['caso', id] as const,
  historicoZona: (zona: string) => ['historico-zona', zona] as const,
  ajustes: ['ajustes'] as const,
  previa: (minutos: number) => ['ajustes', 'previa', minutos] as const,
  analise: (f: FiltroAnalise) => ['analise', f] as const,
  preferencias: ['preferencias'] as const,
  dispositivos: ['dispositivos'] as const,
  planta: ['planta'] as const,
  eventos: (f: object) => ['eventos', f] as const,
  evento: (id: string) => ['evento', id] as const,
  incidentes: (s?: string) => ['incidentes', s ?? 'todos'] as const,
  incidente: (id: string) => ['incidente', id] as const,
  usuarios: ['usuarios'] as const,
  indicadores: (de: string, ate: string) => ['indicadores', de, ate] as const,
  auditoria: (acao?: string) => ['auditoria', acao ?? ''] as const,
  gemeo: ['gemeo'] as const,
  zonas: ['zonas'] as const,
  versoesZona: (id: string) => ['zona-versoes', id] as const,
  calor: (base: string, de: string, ate: string) => ['calor', base, de, ate] as const,
  replay: (de: string, ate: string) => ['replay', de, ate] as const,
  interessados: ['interessados'] as const,
  interessado: (id: string) => ['interessado', id] as const,
};

export function useSessao() {
  return useQuery({
    queryKey: chaves.sessao,
    queryFn: async () => {
      try {
        return await api<Usuario>('/auth/me');
      } catch (e) {
        if (e instanceof ErroApi && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

export function useEntrar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { email: string; senha: string }) => api<Usuario>('/auth/login', { method: 'POST', json: p }),
    onSuccess: (u) => qc.setQueryData(chaves.sessao, u),
  });
}

export function useSair() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      qc.clear();
      qc.setQueryData(chaves.sessao, null);
    },
  });
}

export const usePainel = (f: FiltroPainel) =>
  useQuery({ queryKey: chaves.painel(f), queryFn: () => api<Painel>(`/portal/painel${consulta(f)}`), placeholderData: keepPreviousData, refetchInterval: 60_000 });
export const useCasos = (f: FiltroLista) =>
  useQuery({ queryKey: chaves.casos(f), queryFn: () => api<ListaCasos>(`/portal/casos${consulta({ ...f, limite: 500 })}`), placeholderData: keepPreviousData, refetchInterval: 60_000 });
export const useCaso = (id: string) =>
  useQuery({ queryKey: chaves.caso(id), queryFn: () => api<CasoDetalhe>(`/portal/casos/${id}`), retry: (n, e) => n < 2 && !(e instanceof ErroApi && e.status === 404) });
export const useHistoricoZona = (zona: string) =>
  useQuery({ queryKey: chaves.historicoZona(zona), queryFn: () => api<HistoricoZona>(`/portal/historico-zona${consulta({ zona })}`), staleTime: 60_000 });
export const useAnalise = (f: FiltroAnalise) =>
  useQuery({ queryKey: chaves.analise(f), queryFn: () => api<Analise>(`/portal/analise${consulta(f)}`), placeholderData: keepPreviousData, refetchInterval: 60_000 });
export const useAjustes = () => useQuery({ queryKey: chaves.ajustes, queryFn: () => api<Ajustes>('/portal/ajustes') });
export const usePrevia = (minutos: number, ativo: boolean) =>
  useQuery({ queryKey: chaves.previa(minutos), queryFn: () => api<PreviaAgrupamento>(`/portal/ajustes/agrupamento/previa${consulta({ minutos })}`), placeholderData: keepPreviousData, enabled: ativo });
/** Grava um ajuste por vez, na ordem. Se um falhar, os anteriores já valem, e a tela relê tudo. */
export function useSalvarAjustes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (mudancas: [ChaveAjuste, number | null][]) => {
      for (const [chave, valor] of mudancas) await api<void>(`/portal/ajustes/${chave}`, { method: 'PUT', json: { valor } });
    },
    onSettled: () => Promise.all(['ajustes', 'painel', 'analise', 'casos', 'caso'].map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  });
}
export function useResolverCaso() {
  const invalidar = useInvalidarIncidentes();
  return useMutation({
    mutationFn: ({ id, pedido }: { id: string; pedido: PedidoResolverCaso }) => api<RespostaResolucao>(`/portal/casos/${id}/resolver`, { method: 'POST', json: pedido }),
    // Sem esperar a releitura: a tela já segue para o próximo caso. No erro também relê, porque alguém pode ter resolvido antes.
    onSettled: () => { void invalidar(); },
  });
}
export function useDesfazer() {
  const invalidar = useInvalidarIncidentes();
  return useMutation({
    mutationFn: (resolucaoId: string) => api<void>(`/portal/resolucoes/${resolucaoId}/desfazer`, { method: 'POST' }),
    onSettled: () => { void invalidar(); },
  });
}
export const usePreferencias = (ativo = true) =>
  useQuery({ queryKey: chaves.preferencias, queryFn: () => api<Preferencias>('/portal/preferencias'), staleTime: Infinity, enabled: ativo });
export function useSalvarPreferencias() {
  const qc = useQueryClient();
  return useMutation({
    // Uma gravação por vez: dois cliques seguidos chegam ao servidor na ordem em que foram dados.
    scope: { id: 'preferencias' },
    mutationFn: (p: Partial<Preferencias>) => api<Preferencias>('/portal/preferencias', { method: 'PUT', json: p }),
    onMutate: async (p) => {
      // Uma leitura ainda a caminho traria o valor antigo e desfaria a escolha.
      await qc.cancelQueries({ queryKey: chaves.preferencias });
      qc.setQueryData<Preferencias>(chaves.preferencias, (a) => a && { ...a, ...p });
    },
    // Só quando a leitura foi cancelada antes de chegar; senão, a tela já está certa e pode ter mudanças mais novas.
    onSuccess: (gravadas) => qc.setQueryData<Preferencias>(chaves.preferencias, (a) => a ?? gravadas),
    // Falhou: a tela volta ao que está gravado.
    onError: () => qc.invalidateQueries({ queryKey: chaves.preferencias }),
  });
}
export const useDispositivos = () => useQuery({ queryKey: chaves.dispositivos, queryFn: () => api<DispositivoSaude[]>('/portal/dispositivos'), refetchInterval: 15_000 });
export const usePlanta = () => useQuery({ queryKey: chaves.planta, queryFn: () => api<Planta>('/portal/planta'), staleTime: 5 * 60_000 });

export type FiltrosEventos = { de?: string; ate?: string; zona?: string; tipo?: string; estado?: string; dispositivo?: string; incidente?: string };

export function useEventos(f: FiltrosEventos) {
  return useInfiniteQuery({
    queryKey: chaves.eventos(f),
    queryFn: ({ pageParam }) => api<PaginaEventos>(`/portal/eventos${consulta({ ...f, cursor: pageParam, limite: 50 })}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.proximoCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}

export const useEvento = (id: string) => useQuery({ queryKey: chaves.evento(id), queryFn: () => api<EventoDetalhe>(`/portal/eventos/${id}`) });

/** Evidência é buscada só quando a pessoa pede: cada busca vira um registro de auditoria. */
export function useVerEvidencia() {
  return useMutation({ mutationFn: (id: string) => api<Evidencia>(`/portal/eventos/${id}/evidencia`) });
}

export function useRevisao(id: string) {
  const qc = useQueryClient();
  const atualizar = () => Promise.all([qc.invalidateQueries({ queryKey: chaves.evento(id) }), qc.invalidateQueries({ queryKey: ['eventos'] })]);
  return {
    salvar: useMutation({ mutationFn: (p: { reason: string; note?: string }) => api<void>(`/portal/eventos/${id}/revisao`, { method: 'PUT', json: p }), onSuccess: atualizar }),
    remover: useMutation({ mutationFn: () => api<void>(`/portal/eventos/${id}/revisao`, { method: 'DELETE' }), onSuccess: atualizar }),
  };
}

export const useUsuarios = (ativo = true) =>
  useQuery({ queryKey: chaves.usuarios, queryFn: () => api<UsuarioResumo[]>('/portal/usuarios'), enabled: ativo, staleTime: 5 * 60_000 });

export const useIncidentes = (status?: StatusIncidente) =>
  useQuery({ queryKey: chaves.incidentes(status), queryFn: () => api<IncidenteResumo[]>(`/portal/incidentes${consulta({ status })}`) });

export const useIncidente = (id: string) => useQuery({ queryKey: chaves.incidente(id), queryFn: () => api<IncidenteDetalhe>(`/portal/incidentes/${id}`) });

function useInvalidarIncidentes() {
  const qc = useQueryClient();
  return () => Promise.all(['incidentes', 'incidente', 'eventos', 'evento', 'painel', 'casos', 'caso', 'historico-zona', 'analise'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
}

export function useCriarIncidente() {
  const invalidar = useInvalidarIncidentes();
  return useMutation({
    mutationFn: (p: { title: string; eventIds: string[]; assignedToId?: string | null; dueAt?: string | null }) =>
      api<{ id: string }>('/portal/incidentes', { method: 'POST', json: p }),
    onSuccess: invalidar,
  });
}

export function useAtualizarIncidente(id: string) {
  const invalidar = useInvalidarIncidentes();
  return useMutation({
    mutationFn: (p: { title?: string; status?: StatusIncidente; assignedToId?: string | null; dueAt?: string | null }) =>
      api<void>(`/portal/incidentes/${id}`, { method: 'PATCH', json: p }),
    onSuccess: invalidar,
  });
}

export function useCriarAcao(incidenteId: string) {
  const invalidar = useInvalidarIncidentes();
  return useMutation({
    mutationFn: (p: { kind: string; description: string; ownerId: string; dueAt?: string | null }) =>
      api<{ id: string }>(`/portal/incidentes/${incidenteId}/acoes`, { method: 'POST', json: p }),
    onSuccess: invalidar,
  });
}

export function useAtualizarAcao() {
  const invalidar = useInvalidarIncidentes();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api<void>(`/portal/acoes/${id}`, { method: 'PATCH', json: { status } }),
    onSuccess: invalidar,
  });
}

export const useIndicadores = (de: string, ate: string) =>
  useQuery({ queryKey: chaves.indicadores(de, ate), queryFn: () => api<Indicadores>(`/portal/indicadores${consulta({ de, ate })}`), placeholderData: keepPreviousData });

export function useAuditoria(acao?: string) {
  return useInfiniteQuery({
    queryKey: chaves.auditoria(acao),
    queryFn: ({ pageParam }) => api<PaginaAuditoria>(`/portal/auditoria${consulta({ acao, cursor: pageParam, limite: 50 })}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.proximoCursor ?? undefined,
  });
}

// Fase 5: gêmeo, zonas, mapa de calor e replay.
export const useGemeo = () => useQuery({ queryKey: chaves.gemeo, queryFn: () => api<Gemeo>('/portal/gemeo'), staleTime: 60_000 });
export const useZonas = () => useQuery({ queryKey: chaves.zonas, queryFn: () => api<ZonaPlanta[]>('/portal/zonas') });
export const useVersoesZona = (id: string | null) =>
  useQuery({ queryKey: chaves.versoesZona(id ?? ''), queryFn: () => api<VersaoZona[]>(`/portal/zonas/${id}/versoes`), enabled: !!id });
export const useCalor = (base: BaseCalor, de: string, ate: string) =>
  useQuery({ queryKey: chaves.calor(base, de, ate), queryFn: () => api<MapaCalor>(`/portal/calor${consulta({ base, de, ate })}`), placeholderData: keepPreviousData });
export const useReplay = (de: string | null, ate: string | null) =>
  useQuery({ queryKey: chaves.replay(de ?? '', ate ?? ''), queryFn: () => api<Replay>(`/portal/replay${consulta({ de: de!, ate: ate! })}`), enabled: !!de && !!ate, staleTime: Infinity });

const aposMudarZona = (qc: ReturnType<typeof useQueryClient>) =>
  Promise.all([chaves.zonas, chaves.planta, chaves.gemeo, ['zona-versoes']].map((queryKey) => qc.invalidateQueries({ queryKey })));

export function useSalvarZona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...corpo }: (PedidoSalvarZona | PedidoAtualizarZona) & { id: string | null }) =>
      id ? api<ZonaPlanta>(`/portal/zonas/${id}`, { method: 'PUT', json: corpo }) : api<ZonaPlanta>('/portal/zonas', { method: 'POST', json: corpo }),
    onSettled: () => aposMudarZona(qc),
  });
}

export function useAtivarZona() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active, versaoBase }: { id: string; active: boolean; versaoBase: number }) => api<ZonaPlanta>(`/portal/zonas/${id}`, { method: 'PATCH', json: { active, versaoBase } }),
    onSettled: () => aposMudarZona(qc),
  });
}

// Fase E: contatos do formulário de interesse do site, só para o admin.
export const useInteressados = (ativo: boolean) =>
  useQuery({ queryKey: chaves.interessados, queryFn: () => api<InteressadoResumo[]>('/portal/interessados'), enabled: ativo });
export const useInteressado = (id: string, ativo: boolean) =>
  useQuery({ queryKey: chaves.interessado(id), queryFn: () => api<InteressadoDetalhe>(`/portal/interessados/${id}`), enabled: ativo, retry: false });

export function useStatusInteressado(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (status: StatusInteresse) => api<void>(`/portal/interessados/${id}`, { method: 'PATCH', json: { status } }),
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: chaves.interessado(id) }), qc.invalidateQueries({ queryKey: chaves.interessados })]),
  });
}

export function useApagarInteressado(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>(`/portal/interessados/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.removeQueries({ queryKey: chaves.interessado(id) });
      return qc.invalidateQueries({ queryKey: chaves.interessados });
    },
  });
}

import type {
  DispositivoSaude, EventoDetalhe, Evidencia, IncidenteDetalhe, IncidenteResumo, Indicadores, PaginaAuditoria, PaginaEventos, Planta,
  StatusIncidente, Usuario, UsuarioResumo, VisaoGeral,
} from '@sst/contracts';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, consulta, ErroApi } from './cliente.ts';

export const chaves = {
  sessao: ['sessao'] as const,
  visao: ['visao-geral'] as const,
  dispositivos: ['dispositivos'] as const,
  planta: ['planta'] as const,
  eventos: (f: object) => ['eventos', f] as const,
  evento: (id: string) => ['evento', id] as const,
  incidentes: (s?: string) => ['incidentes', s ?? 'todos'] as const,
  incidente: (id: string) => ['incidente', id] as const,
  usuarios: ['usuarios'] as const,
  indicadores: (de: string, ate: string) => ['indicadores', de, ate] as const,
  auditoria: (acao?: string) => ['auditoria', acao ?? ''] as const,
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

export const useVisaoGeral = () => useQuery({ queryKey: chaves.visao, queryFn: () => api<VisaoGeral>('/portal/visao-geral'), refetchInterval: 30_000 });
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
  return () => Promise.all(['incidentes', 'incidente', 'eventos', 'evento', 'visao-geral'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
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

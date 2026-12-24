// Rótulos em português, sem zod: o site e as marcas do portal importam só isto, e o zod fica fora do pacote inicial.
import type { EpiAssessment } from './comum.ts';
import type { EventType } from './evento.ts';
import type { MotivoRevisao, Papel, StatusAcao, StatusIncidente, TipoAcao } from './portal.ts';
import type { Severidade } from './zona.ts';

export const ROTULO_EPI: Record<EpiAssessment, string> = {
  PRESENT: 'Presente',
  NOT_DETECTED: 'Não detectado',
  UNKNOWN: 'Não foi possível verificar',
};
export const ROTULO_PAPEL: Record<Papel, string> = { ADMIN: 'Administração', TECNICO_SST: 'Técnico de segurança do trabalho', OPERADOR: 'Operador' };
export const ROTULO_TIPO: Record<EventType, string> = {
  PPE_MISSING: 'EPI exigido não detectado',
  ZONE_INTRUSION: 'Entrada em zona de risco',
  INDETERMINATE: 'Não foi possível verificar',
  EVENT_RESOLVED: 'Condição encerrada',
};
export const ROTULO_SEVERIDADE: Record<Severidade, string> = { LOW: 'Baixa', MEDIUM: 'Média', HIGH: 'Alta' };
export const ROTULO_STATUS_INCIDENTE: Record<StatusIncidente, string> = { OPEN: 'Aberto', IN_PROGRESS: 'Em tratativa', CLOSED: 'Encerrado' };
export const ROTULO_TIPO_ACAO: Record<TipoAcao, string> = {
  GUIDANCE: 'Orientação', INSPECTION: 'Inspeção', MAINTENANCE: 'Manutenção', TRAINING: 'Treinamento', OTHER: 'Outra',
};
export const ROTULO_STATUS_ACAO: Record<StatusAcao, string> = { PENDING: 'Pendente', DONE: 'Concluída', CANCELLED: 'Cancelada' };
export const ROTULO_MOTIVO: Record<MotivoRevisao, string> = {
  OCCLUSION: 'Oclusão',
  WRONG_ASSOCIATION: 'Associação errada',
  REFLECTION: 'Reflexo',
  SIMILAR_CLOTHING: 'Roupa semelhante',
  OTHER: 'Outro motivo',
};

// Rótulos em português, sem zod: o site e as marcas do portal importam só isto, e o zod fica fora do pacote inicial.
import type { EpiAssessment } from './comum.ts';
import type { EventType } from './evento.ts';
import type { ParcelaRisco } from './risco.ts';
import type { MotivoRevisao, Papel, StatusAcao, StatusIncidente, TipoAcao } from './portal.ts';
import type { Severidade } from './zona.ts';

export const ROTULO_EPI: Record<EpiAssessment, string> = {
  PRESENT: 'Com',
  NOT_DETECTED: 'Sem',
  UNKNOWN: 'Sem verificação',
};
export const ROTULO_PAPEL: Record<Papel, string> = { ADMIN: 'Administração', TECNICO_SST: 'Técnico de segurança do trabalho', OPERADOR: 'Operador' };
export const ROTULO_TIPO: Record<EventType, string> = {
  PPE_MISSING: 'EPI faltando',
  ZONE_INTRUSION: 'Entrada em zona de risco',
  INDETERMINATE: 'Sem verificação',
  EVENT_RESOLVED: 'Fim registrado',
};
/** "EPI faltando: capacete e colete". O nome vem do que o registro não viu; sem nenhum, fica só o tipo. */
export function rotuloDoTipo(tipo: EventType, ppe?: { helmet: EpiAssessment; vest: EpiAssessment }): string {
  if (tipo !== 'PPE_MISSING' || !ppe) return ROTULO_TIPO[tipo];
  const falta = [ppe.helmet === 'NOT_DETECTED' && 'capacete', ppe.vest === 'NOT_DETECTED' && 'colete'].filter(Boolean).join(' e ');
  return falta ? `${ROTULO_TIPO[tipo]}: ${falta}` : ROTULO_TIPO[tipo];
}
export const ROTULO_SEVERIDADE: Record<Severidade, string> = { LOW: 'Baixa', MEDIUM: 'Média', HIGH: 'Alta' };
export const ROTULO_STATUS_INCIDENTE: Record<StatusIncidente, string> = { OPEN: 'Aberta', IN_PROGRESS: 'Em andamento', CLOSED: 'Encerrada' };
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
/** O que faltava enquanto o tempo em risco corria. */
export const ROTULO_PARCELA: Record<ParcelaRisco, string> = {
  withoutHelmet: 'Sem capacete', withoutVest: 'Sem colete', withoutBoth: 'Sem os dois', fullPpeInRiskZone: 'Com EPI, em zona de risco', unverifiedInRiskZone: 'Sem verificação, em zona de risco',
};
/** Domingo é 0, como em `Date`. */
export const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

/** Espaço que não quebra linha: "3 h 19 min" fica inteiro em qualquer largura. */
const junto = (t: string) => t.replaceAll(' ', '\u00a0');
/** Duração em palavras, a partir de segundos: "1 h 12 min", "19 min", "menos de 1 min". */
export function tempo(s: number) {
  if (s > 0 && s < 60) return junto('menos de 1 min');
  const min = Math.round(s / 60);
  if (min < 60) return junto(`${min} min`);
  const h = Math.floor(min / 60).toLocaleString('pt-BR');
  return junto(min % 60 ? `${h} h ${min % 60} min` : `${h} h`);
}

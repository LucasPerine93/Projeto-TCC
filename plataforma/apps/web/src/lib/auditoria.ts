import { ROTULO_MOTIVO, ROTULO_STATUS_ACAO, ROTULO_STATUS_INCIDENTE, ROTULO_TIPO_ACAO, type MotivoRevisao, type StatusAcao, type StatusIncidente, type TipoAcao } from '@sst/contracts';
import { data } from './formato.ts';

export const ROTULO_ACAO_AUDITORIA: Record<string, string> = {
  LOGIN: 'Entrou no portal',
  LOGIN_FAILED: 'Tentativa de entrada recusada',
  LOGOUT: 'Saiu do portal',
  EVIDENCE_VIEW: 'Consultou evidência',
  EVIDENCE_DENIED: 'Tentou consultar evidência sem permissão',
  EVENT_REVIEW: 'Marcou detecção incorreta',
  EVENT_REVIEW_REMOVE: 'Desfez marcação de detecção incorreta',
  INCIDENT_CREATE: 'Abriu incidente',
  INCIDENT_UPDATE: 'Alterou incidente',
  INCIDENT_LINK_EVENTS: 'Vinculou eventos ao incidente',
  ACTION_CREATE: 'Registrou ação corretiva',
  ACTION_UPDATE: 'Atualizou ação corretiva',
  REPORT_EXPORT: 'Exportou relatório',
};

/** Resumo legível dos detalhes gravados na auditoria. Nunca mostra dado pessoal: só o que a ação registrou. */
export function resumoMetadados(acao: string, m: unknown): string {
  if (!m || typeof m !== 'object') return '';
  const o = m as Record<string, unknown>;
  const partes: string[] = [];
  if (acao === 'INCIDENT_UPDATE') {
    if (o.status) partes.push(`situação: ${ROTULO_STATUS_INCIDENTE[o.status as StatusIncidente]}`);
    if ('assignedToId' in o) partes.push(o.assignedToId ? 'responsável alterado' : 'responsável removido');
    if ('dueAt' in o) partes.push(o.dueAt ? `prazo: ${data(String(o.dueAt))}` : 'prazo removido');
    if (o.title) partes.push('título alterado');
  }
  if (acao === 'ACTION_CREATE' && o.kind) partes.push(ROTULO_TIPO_ACAO[o.kind as TipoAcao]);
  if (acao === 'ACTION_UPDATE' && o.status) partes.push(ROTULO_STATUS_ACAO[o.status as StatusAcao]);
  if (acao === 'EVENT_REVIEW' && o.reason) partes.push(ROTULO_MOTIVO[o.reason as MotivoRevisao]);
  if (typeof o.eventos === 'number') partes.push(`${o.eventos} ${o.eventos === 1 ? 'evento' : 'eventos'}`);
  if (typeof o.linhas === 'number') partes.push(`${o.linhas} linhas`);
  if (o.de && o.ate) partes.push(`${data(String(o.de))} a ${data(String(o.ate))}`);
  return partes.join(' · ');
}

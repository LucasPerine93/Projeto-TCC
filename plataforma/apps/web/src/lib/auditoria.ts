import { ROTULO_MOTIVO, ROTULO_STATUS_ACAO, ROTULO_STATUS_INCIDENTE, ROTULO_TIPO_ACAO, type MotivoRevisao, type StatusAcao, type StatusIncidente, type TipoAcao } from '@sst/contracts';
import { data, dataHora, hora } from './formato.ts';

export const ROTULO_ACAO_AUDITORIA: Record<string, string> = {
  LOGIN: 'Entrou no portal',
  LOGIN_FAILED: 'Tentativa de entrada recusada',
  LOGOUT: 'Saiu do portal',
  EVIDENCE_VIEW: 'Consultou evidência',
  EVIDENCE_DENIED: 'Tentou consultar evidência sem permissão',
  EVENT_REVIEW: 'Marcou detecção incorreta',
  EVENT_REVIEW_REMOVE: 'Desfez marcação de detecção incorreta',
  CASE_RESOLVE: 'Resolveu caso',
  CASE_UNDO: 'Desfez a resolução de um caso',
  SETTING_UPDATE: 'Mudou um ajuste',
  INCIDENT_CREATE: 'Abriu incidente',
  INCIDENT_UPDATE: 'Alterou incidente',
  INCIDENT_LINK_EVENTS: 'Vinculou eventos ao incidente',
  ACTION_CREATE: 'Registrou ação corretiva',
  ACTION_UPDATE: 'Atualizou ação corretiva',
  REPORT_EXPORT: 'Exportou relatório',
  ZONE_CREATE: 'Criou zona',
  ZONE_UPDATE: 'Salvou nova versão de zona',
  ZONE_ACTIVATE: 'Reativou zona',
  ZONE_DEACTIVATE: 'Desativou zona',
  REPLAY_VIEW: 'Abriu o replay de trajetórias',
  INTEREST_LIST: 'Abriu a lista de interessados',
  INTEREST_VIEW: 'Abriu um contato de interessado',
  INTEREST_UPDATE: 'Alterou a situação de um contato',
  INTEREST_DELETE: 'Apagou um contato de interessado',
};

const DESFECHO: Record<string, string> = {
  TRATATIVA: 'tratativa', REGISTRO: 'só registrado', DETECCAO_ERRADA: 'detecção errada', TREATED: 'tratativa', LOGGED: 'só registrado', FALSE_DETECTION: 'detecção errada',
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
  if (acao === 'INTEREST_UPDATE' && o.status) partes.push(o.status === 'RESPONDIDO' ? 'marcado como respondido' : 'voltou para novo');
  if (acao === 'INTEREST_LIST' && typeof o.quantidade === 'number') partes.push(`${o.quantidade} ${o.quantidade === 1 ? 'contato' : 'contatos'}`);
  if (acao === 'EVENT_REVIEW' && o.reason) partes.push(ROTULO_MOTIVO[o.reason as MotivoRevisao]);
  if (acao === 'CASE_RESOLVE' || acao === 'CASE_UNDO') {
    const n = Array.isArray(o.eventos) ? o.eventos.length : 0;
    return `${DESFECHO[String(o.desfecho)] ?? ''} · ${n} ${n === 1 ? 'registro' : 'registros'}`;
  }
  if (acao === 'SETTING_UPDATE') return `${o.de ?? 'sem valor'} → ${o.para ?? 'sem valor'}${o.voltouAoPadrao ? ' (padrão)' : ''}`;
  if (typeof o.eventos === 'number') partes.push(`${o.eventos} ${o.eventos === 1 ? 'evento' : 'eventos'}`);
  if (typeof o.linhas === 'number') partes.push(`${o.linhas} linhas`);
  if (acao === 'ZONE_UPDATE' && typeof o.de === 'number') return `versão ${o.de} → ${o.para}`;
  if ((acao === 'ZONE_CREATE' || acao === 'ZONE_ACTIVATE' || acao === 'ZONE_DEACTIVATE') && typeof o.versao === 'number') partes.push(`versão ${o.versao}`);
  if (acao === 'REPLAY_VIEW' && o.de && o.ate) return `${dataHora(String(o.de))} a ${hora(String(o.ate))} · ${o.trilhas} ${o.trilhas === 1 ? 'trilha' : 'trilhas'}`;
  if (o.de && o.ate) partes.push(`${data(String(o.de))} a ${data(String(o.ate))}`);
  return partes.join(' · ');
}

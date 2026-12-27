import { ROTULO_MOTIVO, ROTULO_STATUS_ACAO, ROTULO_STATUS_INCIDENTE, ROTULO_TIPO_ACAO } from '@sst/contracts';
import { data, dataHora, hora } from './formato.ts';

/** Só o texto da tela. No banco fica o código da ação, que não muda: registros de antes aparecem com as palavras de hoje. */
export const ROTULO_ACAO_AUDITORIA: Record<string, string> = {
  LOGIN: 'Entrou no portal',
  LOGIN_FAILED: 'Tentativa de entrada recusada',
  LOGOUT: 'Saiu do portal',
  EVIDENCE_VIEW: 'Consultou evidência',
  EVIDENCE_DENIED: 'Tentou consultar evidência sem permissão',
  EVENT_REVIEW: 'Marcou detecção errada',
  EVENT_REVIEW_REMOVE: 'Desfez marcação de detecção errada',
  CASE_RESOLVE: 'Resolveu caso',
  CASE_UNDO: 'Desfez a resolução de um caso',
  SETTING_UPDATE: 'Mudou um ajuste',
  INCIDENT_CREATE: 'Abriu tratativa',
  INCIDENT_UPDATE: 'Alterou tratativa',
  INCIDENT_LINK_EVENTS: 'Juntou registros à tratativa',
  ACTION_CREATE: 'Registrou ação corretiva',
  ACTION_UPDATE: 'Atualizou ação corretiva',
  REPORT_EXPORT: 'Exportou relatório',
  ZONE_CREATE: 'Criou zona',
  ZONE_UPDATE: 'Salvou nova versão de zona',
  ZONE_ACTIVATE: 'Reativou zona',
  ZONE_DEACTIVATE: 'Desativou zona',
  REPLAY_VIEW: 'Abriu o replay do piso',
  INTEREST_LIST: 'Abriu a lista de interessados',
  INTEREST_VIEW: 'Abriu um contato de interessado',
  INTEREST_UPDATE: 'Alterou a situação de um contato',
  INTEREST_DELETE: 'Apagou um contato de interessado',
};

/** Ação ou valor que esta versão não conhece aparece como foi gravado, nunca em branco. */
const nome = (rotulos: Record<string, string>, v: unknown) => rotulos[String(v)] ?? String(v);
export const nomeDaAcao = (acao: string) => nome(ROTULO_ACAO_AUDITORIA, acao);

const DESFECHO: Record<string, string> = {
  TRATATIVA: 'tratativa', REGISTRO: 'só registrado', DETECCAO_ERRADA: 'detecção errada', TREATED: 'tratativa', LOGGED: 'só registrado', FALSE_DETECTION: 'detecção errada',
};

/** Resumo legível dos detalhes gravados na auditoria. Nunca mostra dado pessoal: só o que a ação registrou. */
export function resumoMetadados(acao: string, m: unknown): string {
  if (!m || typeof m !== 'object') return '';
  const o = m as Record<string, unknown>;
  const partes: string[] = [];
  if (acao === 'INCIDENT_UPDATE') {
    if (o.status) partes.push(`situação: ${nome(ROTULO_STATUS_INCIDENTE, o.status).toLowerCase()}`);
    if ('assignedToId' in o) partes.push(o.assignedToId ? 'responsável alterado' : 'responsável removido');
    if ('dueAt' in o) partes.push(o.dueAt ? `prazo: ${data(String(o.dueAt))}` : 'prazo removido');
    if (o.title) partes.push('título alterado');
  }
  if (acao === 'ACTION_CREATE' && o.kind) partes.push(nome(ROTULO_TIPO_ACAO, o.kind));
  if (acao === 'ACTION_UPDATE' && o.status) partes.push(nome(ROTULO_STATUS_ACAO, o.status));
  if (acao === 'INTEREST_UPDATE' && o.status) partes.push(o.status === 'RESPONDIDO' ? 'marcado como respondido' : 'voltou para novo');
  if (acao === 'INTEREST_LIST' && typeof o.quantidade === 'number') partes.push(`${o.quantidade} ${o.quantidade === 1 ? 'contato' : 'contatos'}`);
  if (acao === 'EVENT_REVIEW' && o.reason) partes.push(nome(ROTULO_MOTIVO, o.reason));
  if (acao === 'CASE_RESOLVE' || acao === 'CASE_UNDO') {
    const n = Array.isArray(o.eventos) ? o.eventos.length : 0;
    return `${nome(DESFECHO, o.desfecho)}, ${n} ${n === 1 ? 'registro' : 'registros'}`;
  }
  if (acao === 'SETTING_UPDATE') return `${o.de ?? 'sem valor'} → ${o.para ?? 'sem valor'}${o.voltouAoPadrao ? ' (padrão)' : ''}`;
  if (typeof o.eventos === 'number') partes.push(`${o.eventos} ${o.eventos === 1 ? 'registro' : 'registros'}`);
  if (typeof o.linhas === 'number') partes.push(`${o.linhas} linhas`);
  if (acao === 'ZONE_UPDATE' && typeof o.de === 'number') return `versão ${o.de} → ${o.para}`;
  if ((acao === 'ZONE_CREATE' || acao === 'ZONE_ACTIVATE' || acao === 'ZONE_DEACTIVATE') && typeof o.versao === 'number') partes.push(`versão ${o.versao}`);
  if (acao === 'REPLAY_VIEW' && o.de && o.ate) return `${dataHora(String(o.de))} a ${hora(String(o.ate))}, ${o.trilhas} ${o.trilhas === 1 ? 'trajeto' : 'trajetos'}`;
  if (o.de && o.ate) partes.push(`${data(String(o.de))} a ${data(String(o.ate))}`);
  return partes.join(', ');
}

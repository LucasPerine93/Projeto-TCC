import type { Prisma } from '../gerado/prisma/client.ts';
import type { Banco } from '../banco.ts';

/** Ações registradas. Estáveis: a tela de auditoria e o relatório traduzem a partir destes códigos. */
export type AcaoAuditada =
  | 'LOGIN' | 'LOGIN_FAILED' | 'LOGOUT'
  | 'EVIDENCE_VIEW' | 'EVIDENCE_DENIED'
  | 'EVENT_REVIEW' | 'EVENT_REVIEW_REMOVE'
  | 'CASE_RESOLVE' | 'CASE_UNDO'
  | 'SETTING_UPDATE'
  | 'INCIDENT_CREATE' | 'INCIDENT_UPDATE' | 'INCIDENT_LINK_EVENTS'
  | 'ACTION_CREATE' | 'ACTION_UPDATE'
  | 'REPORT_EXPORT'
  | 'ZONE_CREATE' | 'ZONE_UPDATE' | 'ZONE_ACTIVATE' | 'ZONE_DEACTIVATE'
  | 'REPLAY_VIEW'
  | 'INTEREST_LIST' | 'INTEREST_VIEW' | 'INTEREST_UPDATE' | 'INTEREST_DELETE';

type Cliente = Pick<Banco, 'auditLog'> | Prisma.TransactionClient;

export function auditar(banco: Cliente, userId: string | null, action: AcaoAuditada, entity: string, entityId: string | null, metadata?: Prisma.InputJsonValue) {
  return banco.auditLog.create({ data: { userId, action, entity, entityId, ...(metadata !== undefined && { metadata }) } });
}

import type { McUser } from '../types';
import type { Queryable } from '../db/client';

/** Records who did what. Pass the transaction's client so the entry is undone with it. */
export async function audit(
  db: Queryable,
  actor: McUser,
  action: string,
  entityType: string | null,
  entityId: string | number | null,
  detail?: unknown
) {
  await db.query(
    `INSERT INTO audit_logs (actor_id, actor_name, action, entity_type, entity_id, detail)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      actor.id,
      actor.fullName,
      action,
      entityType,
      entityId === null ? null : String(entityId),
      detail === undefined ? null : JSON.stringify(detail),
    ]
  );
}

/** Where a sign-in came from. */
export type ClientInfo = { ip: string | null; userAgent: string | null };

/** Records signing in and out, including failed attempts by people we do not know. */
export async function auditAccess(
  db: Queryable,
  entry: {
    action: 'account.login' | 'account.login_failed' | 'account.logout';
    actorId: number | null;
    actorName: string;
    accountId: string | number | null;
    detail?: unknown;
    client: ClientInfo;
  }
) {
  await db.query(
    `INSERT INTO audit_logs (actor_id, actor_name, action, entity_type, entity_id, detail, ip_address, user_agent)
     VALUES ($1, $2, $3, 'user', $4, $5::jsonb, $6, $7)`,
    [
      entry.actorId,
      entry.actorName,
      entry.action,
      entry.accountId === null ? null : String(entry.accountId),
      entry.detail === undefined ? null : JSON.stringify(entry.detail),
      entry.client.ip,
      entry.client.userAgent,
    ]
  );
}

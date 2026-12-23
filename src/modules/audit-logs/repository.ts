// Reading the audit log. Writing to it is in shared/audit.ts, because every module does that.
import type { Queryable } from '../../db/client';

export type AuditLogRow = {
  occurred_at: Date;
  actor_name: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  detail: unknown;
};

export async function listAuditLogs(db: Queryable) {
  const res = await db.query<AuditLogRow>(
    `SELECT occurred_at, actor_name, action, entity_type, entity_id, detail
     FROM audit_logs
     ORDER BY occurred_at DESC`
  );
  return res.rows;
}

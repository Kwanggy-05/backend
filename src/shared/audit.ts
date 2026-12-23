import type { PoolClient } from 'pg';

import type { McUser } from '../types';

import { query } from '../db/client';

/** Records who did what. Pass the transaction's client so the entry is undone with it. */
export async function audit(
  client: PoolClient | null,
  actor: McUser,
  action: string,
  entityType: string | null,
  entityId: string | number | null,
  detail?: unknown
) {
  const sql = `INSERT INTO audit_logs (actor_id, actor_name, action, entity_type, entity_id, detail)
               VALUES ($1, $2, $3, $4, $5, $6::jsonb)`;
  const params = [
    actor.id,
    actor.fullName,
    action,
    entityType,
    entityId !== null && entityId !== undefined ? String(entityId) : null,
    detail !== undefined ? JSON.stringify(detail) : null,
  ];
  if (client) await client.query(sql, params);
  else await query(sql, params);
}

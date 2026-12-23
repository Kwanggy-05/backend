// SQL for exporting the database and for the tokens the NAS uses to fetch it.
import type { Queryable } from '../../db/client';

/** Everything that is exported. Never add user_sessions or nas_tokens: they hold secrets. */
export const BACKUP_TABLES = [
  'master_data',
  'assets',
  'pm_plans',
  'tickets',
  'ticket_repair_logs',
  'ticket_status_history',
  'ticket_attachments',
  'spare_parts',
  'stock_movements',
  'material_requests',
  'stock_transfer_docs',
  'stock_transfer_items',
  'stock_transfer_evidence',
  'stock_returns',
  'stock_return_items',
  'audit_logs',
  'report_snapshots',
  'app_settings',
  'notifications',
] as const;

type BackupTable = (typeof BACKUP_TABLES)[number];
export type BackupMode = 'manual' | 'auto_pull';

export async function readTable(db: Queryable, table: BackupTable): Promise<unknown[]> {
  return (await db.query(`SELECT * FROM ${table}`)).rows;
}

/** Users are listed column by column, so their password hashes are never exported. */
export async function readUsers(db: Queryable): Promise<unknown[]> {
  const res = await db.query(
    `SELECT id, employee_code, full_name, nickname, department, position, section_id,
            phone, account_status, online, last_seen_at, is_reporter, is_technician,
            is_supervisor, is_admin, must_change_password, password_changed_at,
            created_at, updated_at
     FROM users ORDER BY id`
  );
  return res.rows;
}

export async function countRows(db: Queryable, table: BackupTable) {
  const res = await db.query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM ${table}`);
  return res.rows[0]!.count;
}

export async function measureImages(db: Queryable) {
  const res = await db.query<{ count: number; size_bytes: string }>(
    `SELECT COUNT(*)::int AS count, COALESCE(SUM(size_bytes), 0) AS size_bytes
     FROM (
       SELECT size_bytes FROM ticket_attachments
       UNION ALL
       SELECT size_bytes FROM stock_transfer_evidence
     ) AS images`
  );
  return { count: res.rows[0]!.count, sizeBytes: Number(res.rows[0]!.size_bytes) };
}

// ---------------------------------------------------------------- backup runs

export async function startRun(db: Queryable, mode: BackupMode, triggeredBy: number | null) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO backup_runs (mode, status, triggered_by)
     VALUES ($1::backup_mode, 'running', $2)
     RETURNING id`,
    [mode, triggeredBy]
  );
  return res.rows[0]!.id;
}

export async function finishRun(
  db: Queryable,
  id: string,
  r: {
    durationMs: number;
    filePath: string;
    sizeBytes: number;
    counts: Record<string, number>;
    images: { count: number; sizeBytes: number };
  }
) {
  await db.query(
    `UPDATE backup_runs
     SET status = 'success',
         finished_at = now(),
         duration_ms = $2,
         file_path = $3,
         size_bytes = $4,
         table_counts = $5::jsonb,
         image_count = $6,
         image_size_bytes = $7
     WHERE id = $1`,
    [
      id,
      r.durationMs,
      r.filePath,
      r.sizeBytes,
      JSON.stringify(r.counts),
      r.images.count,
      r.images.sizeBytes,
    ]
  );
}

export async function failRun(db: Queryable, id: string, durationMs: number, error: string) {
  await db.query(
    `UPDATE backup_runs
     SET status = 'failed', finished_at = now(), duration_ms = $2, error_message = $3
     WHERE id = $1`,
    [id, durationMs, error]
  );
}

export async function findLastSuccess(db: Queryable) {
  const res = await db.query<{
    mode: BackupMode;
    finished_at: Date | null;
    size_bytes: string | null;
  }>(
    `SELECT mode::text AS mode, finished_at, size_bytes
     FROM backup_runs
     WHERE status = 'success'
     ORDER BY finished_at DESC NULLS LAST, id DESC
     LIMIT 1`
  );
  return res.rows[0] ?? null;
}

// ---------------------------------------------------------------- NAS tokens

export type NasTokenRow = {
  id: string;
  name: string;
  masked_token: string;
  status: 'active' | 'revoked';
  created_at: Date;
  last_used_at: Date | null;
  last_used_ip: string | null;
  revoked_at: Date | null;
};

const TOKEN_COLUMNS =
  'id, name, masked_token, status, created_at, last_used_at, last_used_ip, revoked_at';

export async function listNasTokens(db: Queryable) {
  const res = await db.query<NasTokenRow>(
    `SELECT ${TOKEN_COLUMNS} FROM nas_tokens ORDER BY created_at DESC`
  );
  return res.rows;
}

export async function insertNasToken(
  db: Queryable,
  t: { name: string; tokenHash: string; maskedToken: string; createdBy: number }
) {
  const res = await db.query<NasTokenRow>(
    `INSERT INTO nas_tokens (name, token_hash, masked_token, status, created_by)
     VALUES ($1, $2, $3, 'active', $4)
     RETURNING ${TOKEN_COLUMNS}`,
    [t.name, t.tokenHash, t.maskedToken, t.createdBy]
  );
  return res.rows[0]!;
}

/** Notes the use of an active token. Returns false when there is no such token. */
export async function useNasToken(db: Queryable, tokenHash: string, ip: string | null) {
  const res = await db.query(
    `UPDATE nas_tokens
     SET last_used_at = now(), last_used_ip = $2
     WHERE token_hash = $1 AND status = 'active'
     RETURNING id`,
    [tokenHash, ip]
  );
  return res.rows.length > 0;
}

export async function lockNasToken(db: Queryable, id: number) {
  const res = await db.query<{ id: string; status: 'active' | 'revoked' }>(
    `SELECT id, status::text AS status FROM nas_tokens WHERE id = $1 FOR UPDATE`,
    [id]
  );
  return res.rows[0] ?? null;
}

export async function setNasTokenRevoked(db: Queryable, id: string) {
  await db.query(`UPDATE nas_tokens SET status = 'revoked', revoked_at = now() WHERE id = $1`, [id]);
}

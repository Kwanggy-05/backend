import type { BackupSummary, McUser, NasTokenItem } from '../types';

import crypto from 'node:crypto';

import { query } from '../db/client';

import { toLegacyBackupPayload } from './backup-legacy-adapter';
import { audit } from '../shared/audit';
import { requireActor } from '../shared/auth-guard';
import { AppError, errText } from '../shared/errors';
import { formatBuddhistFull, formatBuddhistMinutes } from '../shared/format';

// ----------------------------------------------------------------------

type BackupMode = 'manual' | 'auto_pull';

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

// Never exported: users.password_hash, user_sessions, nas_tokens
const SAFE_USER_COLUMNS = `
  id, employee_code, full_name, nickname, department, position, section_id,
  phone, account_status, online, last_seen_at, is_reporter, is_technician,
  is_supervisor, is_admin, must_change_password, password_changed_at,
  created_at, updated_at
`;

export type BackupResult = {
  runId: string;
  filename: string;
  json: string;
  sizeBytes: number;
  counts: Record<string, number>;
  durationMs: number;
};

function makeFilename(exportedAt: string) {
  return `maintenance-backup-${exportedAt.slice(0, 10)}.json`;
}

export async function createBackup(opts: {
  mode: BackupMode;
  triggeredBy: number | null;
  source: 'manual-download' | 'nas-auto-pull';
}): Promise<BackupResult> {
  const startedAt = Date.now();
  const startedAtIso = new Date(startedAt).toISOString();

  const runRes = await query<{ id: number }>(
    `INSERT INTO backup_runs (mode, status, triggered_by)
     VALUES ($1::backup_mode, 'running', $2)
     RETURNING id`,
    [opts.mode, opts.triggeredBy]
  );
  const runId = resRowId(runRes.rows[0]);

  try {
    const tables: Record<string, unknown[]> = {};
    const counts: Record<string, number> = {};

    const results = await Promise.all([
      query(`SELECT ${SAFE_USER_COLUMNS} FROM users ORDER BY id`),
      ...BACKUP_TABLES.map((table) => query(`SELECT * FROM ${table}`)),
      query<{ image_count: number; image_size_bytes: string }>(
        `SELECT
           ((SELECT COUNT(*) FROM ticket_attachments) +
            (SELECT COUNT(*) FROM stock_transfer_evidence))::int AS image_count,
           (COALESCE((SELECT SUM(size_bytes) FROM ticket_attachments), 0) +
            COALESCE((SELECT SUM(size_bytes) FROM stock_transfer_evidence), 0)) AS image_size_bytes`
      ),
    ]);

    const usersRes = results[0] as { rows: unknown[] };
    tables.users = usersRes.rows;
    counts.users = usersRes.rows.length;

    BACKUP_TABLES.forEach((table, index) => {
      const res = results[index + 1] as { rows: unknown[] };
      tables[table] = res.rows;
      counts[table] = res.rows.length;
    });

    const imageRes = results[results.length - 1] as {
      rows: { image_count: number; image_size_bytes: string }[];
    };
    const imageCount = Number(imageRes.rows[0]?.image_count ?? 0);
    const imageSizeBytes = Number(imageRes.rows[0]?.image_size_bytes ?? 0);

    const filename = makeFilename(startedAtIso);
    const payload = toLegacyBackupPayload({
      exportedAt: startedAtIso,
      tables,
    });
    const json = JSON.stringify(payload, null, 2);
    const sizeBytes = Buffer.byteLength(json, 'utf8');
    const durationMs = Date.now() - startedAt;

    await query(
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
        runId,
        durationMs,
        `${opts.source}/${filename}`,
        sizeBytes,
        JSON.stringify(counts),
        imageCount,
        imageSizeBytes,
      ]
    );

    return { runId, filename, json, sizeBytes, counts, durationMs };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    await query(
      `UPDATE backup_runs
       SET status = 'failed', finished_at = now(), duration_ms = $2, error_message = $3
       WHERE id = $1`,
      [runId, durationMs, err instanceof Error ? err.message : String(err)]
    );
    throw err;
  }
}

function resRowId(row: { id: number } | undefined) {
  if (!row) throw new AppError('สร้างรายการ backup_runs ไม่สำเร็จ');
  return String(row.id);
}

export async function getNasTokens(): Promise<NasTokenItem[]> {
  const res = await query<{
    id: number;
    name: string;
    masked_token: string;
    status: 'active' | 'revoked';
    created_at: Date;
    last_used_at: Date | null;
    last_used_ip: string | null;
    revoked_at: Date | null;
  }>(
    `SELECT id, name, masked_token, status, created_at, last_used_at, last_used_ip, revoked_at
     FROM nas_tokens
     ORDER BY created_at DESC`
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    maskedToken: row.masked_token,
    createdAt: formatBuddhistFull(row.created_at) ?? '',
    lastUsed: row.last_used_at ? (formatBuddhistFull(row.last_used_at) ?? '-') : 'ยังไม่เคยใช้งาน',
    lastUsedIp: row.last_used_ip ?? undefined,
    revokedAt: row.revoked_at ? (formatBuddhistFull(row.revoked_at) ?? undefined) : undefined,
    status: row.status === 'active' ? 'ใช้งานอยู่' : 'ยกเลิกแล้ว',
  }));
}

export async function getBackupSummary(): Promise<BackupSummary> {
  const [countResults, imageRes, lastRes] = await Promise.all([
    Promise.all(
      BACKUP_TABLES.map((table) => query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM ${table}`))
    ),
    query<{ image_count: number; image_size_bytes: string }>(
      `SELECT
         ((SELECT COUNT(*) FROM ticket_attachments) +
          (SELECT COUNT(*) FROM stock_transfer_evidence))::int AS image_count,
         (COALESCE((SELECT SUM(size_bytes) FROM ticket_attachments), 0) +
          COALESCE((SELECT SUM(size_bytes) FROM stock_transfer_evidence), 0)) AS image_size_bytes`
    ),
    query<{ mode: string; finished_at: Date | null; size_bytes: string | null }>(
      `SELECT mode::text AS mode, finished_at, size_bytes
       FROM backup_runs
       WHERE status = 'success'
       ORDER BY finished_at DESC NULLS LAST, id DESC
       LIMIT 1`
    ),
  ]);

  const totalRows = countResults.reduce((sum, res) => sum + Number(res.rows[0]?.count ?? 0), 0);
  const imageRow = imageRes.rows[0];
  const lastRow = lastRes.rows[0];

  return {
    tableCount: BACKUP_TABLES.length,
    totalRows,
    imageCount: Number(imageRow?.image_count ?? 0),
    imageSizeBytes: Number(imageRow?.image_size_bytes ?? 0),
    lastBackup: lastRow
      ? {
          finishedAt: formatBuddhistMinutes(lastRow.finished_at) ?? '-',
          mode: lastRow.mode === 'auto_pull' ? 'auto_pull' : 'manual',
          sizeBytes: Number(lastRow.size_bytes ?? 0),
        }
      : null,
  };
}

// ----------------------------------------------------------------------
// Backup / NAS tokens
// ----------------------------------------------------------------------

export async function createNasToken(user: McUser | null, name: string) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const trimmed = name.trim();
    if (!trimmed) return { ok: false as const, error: 'กรุณาระบุชื่อ Token' };
    const plaintext = `nas_${crypto.randomBytes(24).toString('hex')}`;
    const tokenHash = crypto.createHash('sha256').update(plaintext).digest('hex');
    const maskedToken = `nas_${plaintext.slice(4, 10)}••••••••`;
    const res = await query<{ id: number; created_at: Date }>(
      `INSERT INTO nas_tokens (name, token_hash, masked_token, status, created_by)
       VALUES ($1, $2, $3, 'active', $4)
       RETURNING id, created_at`,
      [trimmed, tokenHash, maskedToken, actorUser.id]
    );
    const item: NasTokenItem = {
      id: String(res.rows[0].id),
      name: trimmed,
      maskedToken,
      createdAt: formatBuddhistFull(res.rows[0].created_at) ?? '',
      lastUsed: 'ยังไม่เคยใช้งาน',
      status: 'ใช้งานอยู่',
    };
    await audit(null, actorUser, 'nas_token.create', 'nas_token', item.id, { name: trimmed });
    return { ok: true as const, item, plaintextToken: plaintext };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'สร้าง Token ไม่สำเร็จ') };
  }
}

export async function revokeNasToken(user: McUser | null, tokenId: string) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const existing = await query<{ id: number; status: string }>(
      `SELECT id, status::text AS status FROM nas_tokens WHERE id = $1 LIMIT 1`,
      [Number(tokenId)]
    );
    if (existing.rowCount === 0) return { ok: false as const, error: 'ไม่พบ Token' };
    if (existing.rows[0].status === 'active') {
      await query(
        `UPDATE nas_tokens SET status = 'revoked', revoked_at = now() WHERE id = $1`,
        [existing.rows[0].id]
      );
      await audit(null, actorUser, 'nas_token.revoke', 'nas_token', existing.rows[0].id, {});
    }
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'ยกเลิก Token ไม่สำเร็จ') };
  }
}

export async function refreshNasTokens(user: McUser | null) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const items = await getNasTokens();
    return { ok: true as const, items };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'ตรวจสอบสถานะ Token ไม่สำเร็จ') };
  }
}

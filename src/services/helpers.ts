import type { McRole, McUser } from '../types';

import crypto from 'node:crypto';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';

import type { PoolClient } from 'pg';

import { query } from '../db';
import { uploadRoot } from '../env';

// ----------------------------------------------------------------------

export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

export function requireActor(
  user: McUser | null,
  required: McRole[] = []
): { user: McUser } | { error: string } {
  if (!user) return { error: 'กรุณาเข้าสู่ระบบ' };
  if (required.length > 0 && !required.some((role) => user.roles[role])) {
    return { error: 'ไม่มีสิทธิ์ดำเนินการนี้' };
  }
  return { user };
}

export function errText(err: unknown, fallback: string) {
  return err instanceof Error && err.message ? err.message : fallback;
}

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

export function bangkokDateParts() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return { yyyy: map.year, mm: map.month, dd: map.day };
}

export function bangkokDateStamp() {
  const { yyyy, mm, dd } = bangkokDateParts();
  return `${yyyy}${mm}${dd}`;
}

export async function nextTicketNo(client: PoolClient) {
  const { yyyy, mm } = bangkokDateParts();
  const prefix = `MT-${yyyy.slice(2)}${mm}-`;
  await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [prefix]);
  const res = await client.query<{ ticket_no: string }>(
    `SELECT ticket_no FROM tickets
     WHERE ticket_no LIKE $1
     ORDER BY ticket_no DESC
     LIMIT 1`,
    [`${prefix}%`]
  );
  const lastSeq = res.rows[0]
    ? Number.parseInt(res.rows[0].ticket_no.slice(prefix.length), 10) || 0
    : 0;
  return `${prefix}${String(lastSeq + 1).padStart(5, '0')}`;
}

export async function nextMaterialRequestNo(client: PoolClient) {
  const { yyyy, mm } = bangkokDateParts();
  const prefix = `MR-${yyyy.slice(2)}${mm}-`;
  await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [prefix]);
  const res = await client.query<{ request_no: string }>(
    `SELECT request_no FROM material_requests
     WHERE request_no LIKE $1
     ORDER BY request_no DESC
     LIMIT 1`,
    [`${prefix}%`]
  );
  const lastSeq = res.rows[0]
    ? Number.parseInt(res.rows[0].request_no.slice(prefix.length), 10) || 0
    : 0;
  return `${prefix}${String(lastSeq + 1).padStart(3, '0')}`;
}

export async function nextTransferDocNo(client: PoolClient, prefixCode: string) {
  const prefix = `${prefixCode}-${bangkokDateStamp().slice(2)}-`;
  await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [prefix]);
  const res = await client.query<{ doc_no: string }>(
    `SELECT doc_no FROM stock_transfer_docs
     WHERE doc_no LIKE $1
     ORDER BY doc_no DESC
     LIMIT 1`,
    [`${prefix}%`]
  );
  const lastSeq = res.rows[0] ? Number.parseInt(res.rows[0].doc_no.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, '0')}`;
}

export async function nextStockReceiveRef(client: PoolClient) {
  const prefix = `GR-${bangkokDateStamp().slice(2)}-`;
  await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [prefix]);
  const res = await client.query<{ ref_doc: string | null }>(
    `SELECT ref_doc FROM stock_movements
     WHERE ref_doc LIKE $1
     ORDER BY ref_doc DESC
     LIMIT 1`,
    [`${prefix}%`]
  );
  const lastSeq = res.rows[0]?.ref_doc
    ? Number.parseInt(res.rows[0].ref_doc.slice(prefix.length), 10) || 0
    : 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, '0')}`;
}

export async function nextReturnDocNo(client: PoolClient, prefixCode: string) {
  const prefix = `${prefixCode}-${bangkokDateStamp().slice(2)}-`;
  await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [prefix]);
  const res = await client.query<{ doc_no: string }>(
    `SELECT doc_no FROM stock_returns
     WHERE doc_no LIKE $1
     ORDER BY doc_no DESC
     LIMIT 1`,
    [`${prefix}%`]
  );
  const lastSeq = res.rows[0] ? Number.parseInt(res.rows[0].doc_no.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, '0')}`;
}

export function parseLocalDateTime(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return new Date();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}:00+07:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}+07:00`);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

// ----------------------------------------------------------------------
// Uploads
// ----------------------------------------------------------------------

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const IMAGE_EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/bmp': 'bmp',
};

export function validateImageFile(file: File) {
  if (!file || file.size <= 0) throw new Error('ไฟล์รูปภาพว่างเปล่า');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('ไฟล์รูปภาพต้องมีขนาดไม่เกิน 10 MB');
  const mime = (file.type || '').toLowerCase();
  if (!mime.startsWith('image/')) throw new Error('รองรับเฉพาะไฟล์รูปภาพเท่านั้น');
  const ext = IMAGE_EXT_BY_MIME[mime];
  if (!ext) throw new Error('รองรับเฉพาะรูปภาพ JPG, PNG, WEBP, GIF, HEIC หรือ BMP');
  return { mime, ext };
}

export function fileCapturedAt(file: File) {
  if (file.lastModified && file.lastModified > 0) return new Date(file.lastModified);
  return new Date();
}

export async function saveImageFile(file: File, folder: string) {
  const { mime, ext } = validateImageFile(file);
  const safeFolder = folder.replace(/[^a-zA-Z0-9_/-]/g, '');
  const dir = path.join(uploadRoot, safeFolder);
  await mkdir(dir, { recursive: true });
  const storedName = `${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(dir, storedName), buffer);
  return {
    filePath: `/uploads/${safeFolder}/${storedName}`,
    fileName: file.name || storedName,
    mimeType: mime,
    sizeBytes: file.size,
    capturedAt: fileCapturedAt(file),
  };
}

export function isFileEntry(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as File).arrayBuffer === 'function' &&
    typeof (value as File).size === 'number'
  );
}

export function formFiles(formData: FormData, key: string) {
  return formData.getAll(key).filter(isFileEntry);
}

export function formFile(formData: FormData, key: string) {
  const value = formData.get(key);
  return isFileEntry(value) ? value : null;
}

export function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { afterAll } from 'bun:test';

import pool from '../../src/db/client';
import { app } from '../../src/app';
import { hashPassword } from '../../src/modules/auth/password';

// ---------------------------------------------------------------- safety

// Checked while loading, so with any other database not a single test or setup step runs.
// src/config/env.ts prefers DATABASE_URL over every other setting, so this is the one that counts.
if (!/^postgresql:\/\/postgres@127\.0\.0\.1:55432\/servicedc_test_/.test(process.env.DATABASE_URL ?? '')) {
  throw new Error('These tests change data. Start them with "bun run test", which uses a temporary database.');
}

// ---------------------------------------------------------------- which APIs were exercised

const routes = app.routes
  .filter((r) => r.path.startsWith('/api/'))
  .map((r) => ({
    name: `${r.method} ${r.path}`,
    method: r.method,
    // Fixed segments first, so /api/members/presence is not mistaken for /api/members/:userId
    params: (r.path.match(/:/g) ?? []).length,
    regex: new RegExp(`^${r.path.replace(/:[^/]+/g, '[^/]+')}$`),
  }))
  .sort((a, b) => a.params - b.params);

export const routeNames = routes.map((r) => r.name).sort();
const succeeded = new Set<string>();

afterAll(async () => {
  const dir = process.env.TEST_HITS_DIR;
  if (dir) {
    const file = join(dir, process.env.DB_NAME!);
    writeFileSync(`${file}.routes.json`, JSON.stringify(routeNames));
    writeFileSync(`${file}.hits.json`, JSON.stringify([...succeeded]));
  }
  await pool.end();
});

// ---------------------------------------------------------------- calling the API

// Tests read whatever the API returns, so the body is deliberately untyped.
export type Reply = { status: number; body: any; headers: Headers };

export type Session = { cookie: string; id: number; name: string };

export async function call(
  who: Session | null,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {}
): Promise<Reply> {
  const init: RequestInit = { method, headers: { ...headers } };
  const h = init.headers as Record<string, string>;
  if (who) h.cookie = who.cookie;
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    h['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await app.handle(new Request(`http://localhost${path}`, init));
  const text = await res.text();
  let parsed: any = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON: keep the text.
  }
  if (res.ok && parsed?.ok !== false) {
    const pathname = path.split('?')[0]!;
    const route = routes.find((r) => r.method === method && r.regex.test(pathname));
    if (route) succeeded.add(route.name);
  }
  return { status: res.status, body: parsed, headers: res.headers };
}

export function form(fields: Record<string, string | File | File[] | undefined>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value]) data.append(key, v);
  }
  return data;
}

export function photo(name = 'photo.png', type = 'image/png', size = 64) {
  const bytes = new Uint8Array(size).fill(7);
  // The first bytes of a real file, because uploads are checked by their content.
  const start = { 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }[type];
  if (start && size > 0) bytes.set(start);
  return new File([bytes], name, { type });
}

// ---------------------------------------------------------------- data

export async function rows(sql: string, params: unknown[] = []): Promise<any[]> {
  return (await pool.query(sql, params)).rows;
}

export async function row(sql: string, params: unknown[] = []): Promise<any> {
  return (await rows(sql, params))[0];
}

export const PASSWORD = 'Test-only-1';

type Role = 'reporter' | 'technician' | 'supervisor' | 'admin';

export async function signedIn(name: string, ...roles: Role[]): Promise<Session> {
  const user = await row(
    `INSERT INTO users (employee_code, full_name, phone, department, password_hash, account_status,
                        is_reporter, is_technician, is_supervisor, is_admin)
     VALUES ($1, $1, '0800000000', 'Test dept', $2, 'active', $3, $4, $5, $6) RETURNING id`,
    [name, hashPassword(PASSWORD), ...['reporter', 'technician', 'supervisor', 'admin'].map((r) => roles.includes(r as Role))]
  );
  const res = await call(null, 'POST', '/api/auth/sign-in', { employeeCode: name, password: PASSWORD });
  return { cookie: res.headers.get('set-cookie')!.split(';')[0]!, id: Number(user.id), name };
}

/** Makes every insert into a table fail, to prove that a half-finished action is undone. */
export async function whileInsertsFail(table: string, run: () => Promise<void>) {
  await pool.query(`CREATE OR REPLACE FUNCTION test_fail() RETURNS trigger LANGUAGE plpgsql
                    AS $$ BEGIN RAISE EXCEPTION 'forced failure'; END $$`);
  await pool.query(`CREATE TRIGGER test_fail BEFORE INSERT ON ${table} EXECUTE FUNCTION test_fail()`);
  try {
    await run();
  } finally {
    await pool.query(`DROP TRIGGER test_fail ON ${table}`);
  }
}

export const NOT_SIGNED_IN = { ok: false, error: 'กรุณาเข้าสู่ระบบ' };
export const NOT_ALLOWED = { ok: false, error: 'ไม่มีสิทธิ์ดำเนินการนี้' };
export const fail = (error: string) => ({ ok: false, error });

/** Replaces whatever differs between runs, so records can be compared with a snapshot. */
export function steady(value: unknown, names: Record<string, string> = {}) {
  let json = JSON.stringify(value)
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'FILE')
    .replace(/\b(BI|RT|CN|GR)-\d{6}-/g, '$1-DATE-')
    .replace(/\b(MT|MR)-\d{4}-/g, '$1-DATE-')
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, (time) => (time.startsWith('2026-12-20') ? time : 'TIME'));
  for (const [from, to] of Object.entries(names)) json = json.replaceAll(from, to);
  return JSON.parse(json);
}

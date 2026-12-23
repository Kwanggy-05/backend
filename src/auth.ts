import type { McUser, AuthUserPayload } from './types';

import crypto from 'node:crypto';
import { Elysia } from 'elysia';

import { query } from './db';

export type { McRole, McUser, AuthUserPayload } from './types';

// ----------------------------------------------------------------------

export const SESSION_COOKIE = 'mc_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

// ----------------------------------------------------------------------
// Password hashing (Node built-in scrypt; no external dependency)
// ----------------------------------------------------------------------

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string | null | undefined) {
  if (!password || !stored || stored.startsWith('!')) return false;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  try {
    const calculated = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    if (calculated.length !== expected.length) return false;
    return crypto.timingSafeEqual(calculated, expected);
  } catch {
    return false;
  }
}

export function generateTempPassword() {
  return `Mc-${crypto.randomBytes(6).toString('hex')}`;
}

// ----------------------------------------------------------------------
// Cookies
// ----------------------------------------------------------------------

export function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    const key = (eq >= 0 ? trimmed.slice(0, eq) : trimmed).trim();
    if (key !== name) continue;
    const raw = eq >= 0 ? trimmed.slice(eq + 1).trim() : '';
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

// ----------------------------------------------------------------------
// Sessions
// ----------------------------------------------------------------------

export function hashSessionToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSession(
  userId: number,
  meta: { ip: string | null; userAgent: string | null }
) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await query(
    `INSERT INTO user_sessions (user_id, session_token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, tokenHash, meta.ip, meta.userAgent, expiresAt]
  );
  return { token, expiresAt };
}

export async function revokeSessionByToken(token: string) {
  const tokenHash = hashSessionToken(token);
  const res = await query<{ user_id: number }>(
    `UPDATE user_sessions
     SET revoked_at = now()
     WHERE session_token_hash = $1 AND revoked_at IS NULL
     RETURNING user_id`,
    [tokenHash]
  );
  return res.rows[0]?.user_id ?? null;
}

// ----------------------------------------------------------------------
// Current user
// ----------------------------------------------------------------------

type CurrentUserRow = {
  id: number;
  employee_code: string;
  full_name: string;
  nickname: string | null;
  department: string | null;
  position: string | null;
  section_id: number | null;
  section_name: string | null;
  phone: string | null;
  must_change_password: boolean;
  is_reporter: boolean;
  is_technician: boolean;
  is_supervisor: boolean;
  is_admin: boolean;
};

export async function getCurrentUser(request: Request): Promise<McUser | null> {
  const token = parseCookie(request.headers.get('cookie'), SESSION_COOKIE);
  if (!token) return null;

  const res = await query<CurrentUserRow>(
    `SELECT u.id, u.employee_code, u.full_name, u.nickname, u.department, u.position,
            u.section_id, s.name AS section_name, u.phone, u.must_change_password,
            u.is_reporter, u.is_technician, u.is_supervisor, u.is_admin
     FROM user_sessions us
     JOIN users u ON u.id = us.user_id
     LEFT JOIN master_data s ON s.id = u.section_id
     WHERE us.session_token_hash = $1
       AND us.revoked_at IS NULL
       AND us.expires_at > now()
       AND u.account_status = 'active'
     LIMIT 1`,
    [hashSessionToken(token)]
  );

  const row = res.rows[0];
  if (!row) return null;

  return {
    id: Number(row.id),
    employeeCode: row.employee_code,
    fullName: row.full_name,
    nickname: row.nickname,
    department: row.department,
    position: row.position,
    sectionId: row.section_id !== null ? Number(row.section_id) : null,
    sectionName: row.section_name,
    phone: row.phone,
    mustChangePassword: row.must_change_password,
    roles: {
      reporter: row.is_reporter,
      technician: row.is_technician,
      supervisor: row.is_supervisor,
      admin: row.is_admin,
    },
  };
}

export function roleLabelFor(user: McUser) {
  const labels: string[] = [];
  if (user.roles.reporter) labels.push('ผู้แจ้งซ่อม');
  if (user.roles.technician) labels.push('ช่างผู้ซ่อม');
  if (user.roles.supervisor) labels.push('Supervisor');
  if (user.roles.admin) labels.push('Admin');
  return `สิทธิ์: ${labels.length ? labels.join(' + ') : 'ไม่มีสิทธิ์'}`;
}

export function toAuthUserPayload(user: McUser): AuthUserPayload {
  const role = user.roles.admin
    ? 'admin'
    : user.roles.supervisor
      ? 'supervisor'
      : user.roles.technician
        ? 'technician'
        : 'reporter';
  return {
    ...user,
    name: user.fullName,
    role,
    roleLabel: roleLabelFor(user),
  };
}

export const authPlugin = new Elysia({ name: 'auth' }).derive(
  { as: 'scoped' },
  async ({ request }) => ({ user: await getCurrentUser(request) })
);

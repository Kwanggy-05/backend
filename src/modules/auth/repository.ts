// SQL about signing in: accounts, sessions and who is online.
import type { ClientInfo } from '../../shared/audit';
import type { Queryable } from '../../db/client';

export type UserRow = {
  id: string;
  employee_code: string;
  full_name: string;
  nickname: string | null;
  department: string | null;
  position: string | null;
  section_id: string | null;
  section_name: string | null;
  phone: string | null;
  must_change_password: boolean;
  is_reporter: boolean;
  is_technician: boolean;
  is_supervisor: boolean;
  is_admin: boolean;
};

const USER_COLUMNS = `
  u.id, u.employee_code, u.full_name, u.nickname, u.department, u.position,
  u.section_id, s.name AS section_name, u.phone, u.must_change_password,
  u.is_reporter, u.is_technician, u.is_supervisor, u.is_admin`;

// ---------------------------------------------------------------- accounts

export async function findPasswordHashById(db: Queryable, userId: number) {
  const res = await db.query<{ password_hash: string | null }>(
    `SELECT password_hash FROM users WHERE id = $1`,
    [userId]
  );
  return res.rows[0]?.password_hash ?? null;
}

export async function findAccount(db: Queryable, employeeCode: string) {
  const res = await db.query<
    UserRow & { password_hash: string; account_status: 'active' | 'suspended' }
  >(
    `SELECT ${USER_COLUMNS}, u.password_hash, u.account_status
     FROM users u
     LEFT JOIN master_data s ON s.id = u.section_id
     WHERE u.employee_code = $1`,
    [employeeCode]
  );
  return res.rows[0] ?? null;
}

/** The active user behind a session that is neither signed out nor expired. */
export async function findUserBySession(db: Queryable, tokenHash: string) {
  const res = await db.query<UserRow>(
    `SELECT ${USER_COLUMNS}
     FROM user_sessions us
     JOIN users u ON u.id = us.user_id
     LEFT JOIN master_data s ON s.id = u.section_id
     WHERE us.session_token_hash = $1
       AND us.revoked_at IS NULL
       AND us.expires_at > now()
       AND u.account_status = 'active'`,
    [tokenHash]
  );
  return res.rows[0] ?? null;
}

// ---------------------------------------------------------------- sessions

export async function insertSession(
  db: Queryable,
  s: { userId: string; tokenHash: string; client: ClientInfo; expiresAt: Date }
) {
  await db.query(
    `INSERT INTO user_sessions (user_id, session_token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [s.userId, s.tokenHash, s.client.ip, s.client.userAgent, s.expiresAt]
  );
}

/** Ends one session. Returns its user, or null when it had already ended. */
export async function revokeSession(db: Queryable, tokenHash: string) {
  const res = await db.query<{ user_id: string }>(
    `UPDATE user_sessions SET revoked_at = now()
     WHERE session_token_hash = $1 AND revoked_at IS NULL
     RETURNING user_id`,
    [tokenHash]
  );
  return res.rows[0]?.user_id ?? null;
}

export async function revokeAllSessions(db: Queryable, userId: number) {
  await db.query(
    `UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
}

// ---------------------------------------------------------------- presence

/** Notes that a valid session is in use. Returns its user, or null when it is not valid. */
export async function touchSession(db: Queryable, tokenHash: string) {
  const res = await db.query<{ user_id: string }>(
    `UPDATE user_sessions s
     SET last_active_at = now()
     FROM users u
     WHERE s.session_token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > now()
       AND u.id = s.user_id
       AND u.account_status = 'active'
     RETURNING s.user_id`,
    [tokenHash]
  );
  return res.rows[0]?.user_id ?? null;
}

/** Makes a session count as inactive without signing it out, for a closed browser tab. */
export async function idleSession(db: Queryable, tokenHash: string) {
  const res = await db.query<{ user_id: string }>(
    `UPDATE user_sessions
     SET last_active_at = now() - interval '10 minutes'
     WHERE session_token_hash = $1 AND revoked_at IS NULL
     RETURNING user_id`,
    [tokenHash]
  );
  return res.rows[0]?.user_id ?? null;
}

export async function setOnline(db: Queryable, userId: string) {
  await db.query(
    `UPDATE users SET online = TRUE, last_seen_at = now(), updated_at = now() WHERE id = $1`,
    [userId]
  );
}

/** A user stays online while any of their other sessions was active in the last 2 minutes. */
export async function refreshOnline(db: Queryable, userId: string) {
  await db.query(
    `UPDATE users u
     SET online = EXISTS (
           SELECT 1 FROM user_sessions s
           WHERE s.user_id = u.id
             AND s.revoked_at IS NULL
             AND s.expires_at > now()
             AND s.last_active_at > now() - interval '2 minutes'
         ),
         last_seen_at = now(),
         updated_at = now()
     WHERE u.id = $1`,
    [userId]
  );
}

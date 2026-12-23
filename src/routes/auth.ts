import { Elysia } from 'elysia';

import { query } from '../db/client';
import {
  parseCookie,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSession,
  getCurrentUser,
  hashSessionToken,
  revokeSessionByToken,
  toAuthUserPayload,
  verifyPassword,
} from '../auth';

// ----------------------------------------------------------------------

type UserRow = {
  id: number;
  employee_code: string;
  full_name: string;
  nickname: string | null;
  department: string | null;
  position: string | null;
  section_id: number | null;
  section_name: string | null;
  phone: string | null;
  password_hash: string;
  account_status: 'active' | 'suspended';
  must_change_password: boolean;
  is_reporter: boolean;
  is_technician: boolean;
  is_supervisor: boolean;
  is_admin: boolean;
};

function clientIp(request: Request) {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    null
  );
}

export const authRoutes = new Elysia()
  .post('/api/auth/sign-in', async ({ request, cookie, set }) => {
    let body: { employeeCode?: string; email?: string; password?: string };
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== 'object') throw new Error('invalid');
      body = parsed;
    } catch {
      set.status = 400;
      return { message: 'ข้อมูลไม่ถูกต้อง' };
    }

    const employeeCode = String(body.employeeCode ?? body.email ?? '').trim();
    const password = String(body.password ?? '');
    if (!employeeCode || !password) {
      set.status = 400;
      return { message: 'กรุณากรอกรหัสพนักงานและรหัสผ่าน' };
    }

    const ip = clientIp(request);
    const userAgent = request.headers.get('user-agent');

    const res = await query<UserRow>(
      `SELECT u.id, u.employee_code, u.full_name, u.nickname, u.department, u.position,
              u.section_id, s.name AS section_name, u.phone, u.password_hash, u.account_status,
              u.must_change_password, u.is_reporter, u.is_technician, u.is_supervisor, u.is_admin
       FROM users u
       LEFT JOIN master_data s ON s.id = u.section_id
       WHERE u.employee_code = $1
       LIMIT 1`,
      [employeeCode]
    );

    const row = res.rows[0];
    const invalidPassword = !row || !verifyPassword(password, row.password_hash);

    if (invalidPassword) {
      await query(
        `INSERT INTO audit_logs (actor_name, action, entity_type, entity_id, detail, ip_address, user_agent)
         VALUES ($1, 'account.login_failed', 'user', $2, $3::jsonb, $4, $5)`,
        [
          row?.full_name ?? employeeCode,
          row ? String(row.id) : null,
          JSON.stringify({ employeeCode }),
          ip,
          userAgent,
        ]
      );
      set.status = 401;
      return { message: 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง' };
    }

    if (row.password_hash.startsWith('!')) {
      set.status = 403;
      return { message: 'บัญชีนี้ยังไม่ได้ตั้งรหัสผ่าน กรุณาให้ผู้ดูแลระบบรีเซ็ตรหัสผ่าน' };
    }

    if (row.account_status !== 'active') {
      set.status = 403;
      return { message: 'บัญชีนี้ถูกระงับการใช้งาน' };
    }

    const { token, expiresAt } = await createSession(row.id, { ip, userAgent });

    await query(
      `UPDATE users SET online = TRUE, last_seen_at = now(), updated_at = now() WHERE id = $1`,
      [row.id]
    );
    await query(
      `INSERT INTO audit_logs (actor_id, actor_name, action, entity_type, entity_id, detail, ip_address, user_agent)
       VALUES ($1, $2, 'account.login', 'user', $3, $4::jsonb, $5, $6)`,
      [row.id, row.full_name, String(row.id), JSON.stringify({ employeeCode }), ip, userAgent]
    );

    cookie[SESSION_COOKIE].set({
      value: token,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_TTL_SECONDS,
      expires: expiresAt,
    });

    return {
      ok: true,
      user: {
        id: Number(row.id),
        employeeCode: row.employee_code,
        fullName: row.full_name,
        name: row.full_name,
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
      },
    };
  })
  .post('/api/auth/sign-out', async ({ request, cookie }) => {
    const token = parseCookie(request.headers.get('cookie'), SESSION_COOKIE);
    const current = await getCurrentUser(request);

    if (token) {
      const userId = await revokeSessionByToken(token);
      if (userId) {
        await query(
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
    }

    if (current) {
      await query(
        `INSERT INTO audit_logs (actor_id, actor_name, action, entity_type, entity_id, detail, ip_address, user_agent)
         VALUES ($1, $2, 'account.logout', 'user', $3, NULL, $4, $5)`,
        [current.id, current.fullName, String(current.id), clientIp(request), request.headers.get('user-agent')]
      );
    }

    cookie[SESSION_COOKIE].set({
      value: '',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 0,
    });

    return { ok: true };
  })
  .get('/api/auth/me', async ({ request, set }) => {
    const user = await getCurrentUser(request);
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return { user: toAuthUserPayload(user) };
  })
  .post('/api/auth/heartbeat', async ({ request, set }) => {
    const token = parseCookie(request.headers.get('cookie'), SESSION_COOKIE);
    if (!token) {
      set.status = 401;
      return { ok: false };
    }

    const res = await query<{ user_id: number }>(
      `UPDATE user_sessions s
       SET last_active_at = now()
       FROM users u
       WHERE s.session_token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > now()
         AND u.id = s.user_id
         AND u.account_status = 'active'
       RETURNING s.user_id`,
      [hashSessionToken(token)]
    );
    const userId = res.rows[0]?.user_id;
    if (!userId) {
      set.status = 401;
      return { ok: false };
    }

    await query(
      `UPDATE users
       SET online = TRUE, last_seen_at = now(), updated_at = now()
       WHERE id = $1`,
      [userId]
    );

    return { ok: true };
  })
  .post('/api/auth/offline', async ({ request }) => {
    const token = parseCookie(request.headers.get('cookie'), SESSION_COOKIE);
    if (!token) {
      return { ok: true };
    }

    const res = await query<{ user_id: number }>(
      `UPDATE user_sessions
       SET last_active_at = now() - interval '10 minutes'
       WHERE session_token_hash = $1 AND revoked_at IS NULL
       RETURNING user_id`,
      [hashSessionToken(token)]
    );
    const userId = res.rows[0]?.user_id;
    if (userId) {
      await query(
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

    return { ok: true };
  });

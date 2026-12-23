import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { clientInfo } from '../../shared/request';
import { SESSION_COOKIE, SESSION_TTL_SECONDS, sessionToken } from './cookie';
import { toAuthUser } from './mapper';
import * as auth from './service';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
} as const;

export const authRoutes = new Elysia({ prefix: '/api/auth' })
  .post('/sign-in', async ({ body, request, cookie, status }) => {
    if (!body || typeof body !== 'object') return status(400, { message: 'ข้อมูลไม่ถูกต้อง' });
    const input = body as { employeeCode?: unknown; email?: unknown; password?: unknown };
    const employeeCode = String(input.employeeCode ?? input.email ?? '').trim();
    const password = String(input.password ?? '');
    if (!employeeCode || !password) {
      return status(400, { message: 'กรุณากรอกรหัสพนักงานและรหัสผ่าน' });
    }

    const result = await auth.signIn(employeeCode, password, clientInfo(request));
    if (!result.ok) return status(result.status, { message: result.message });

    cookie[SESSION_COOKIE]!.set({
      ...cookieOptions,
      value: result.token,
      maxAge: SESSION_TTL_SECONDS,
      expires: result.expiresAt,
    });
    return { ok: true, user: { ...result.user, name: result.user.fullName } };
  })
  .post('/sign-out', async ({ request, cookie }) => {
    await auth.signOut(sessionToken(request), clientInfo(request));
    cookie[SESSION_COOKIE]!.set({ ...cookieOptions, value: '', maxAge: 0 });
    return { ok: true };
  })
  .post('/heartbeat', async ({ request, status }) =>
    (await auth.heartbeat(sessionToken(request))) ? { ok: true } : status(401, { ok: false })
  )
  .post('/offline', async ({ request }) => {
    await auth.goOffline(sessionToken(request));
    return { ok: true };
  })
  .use(authPlugin)
  .get('/me', async ({ user, status }) =>
    user ? { user: toAuthUser(user) } : status(401, { message: 'Unauthenticated' })
  );

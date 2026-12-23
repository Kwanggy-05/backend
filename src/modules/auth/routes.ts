import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { INVALID_INPUT } from '../../shared/errors';
import { clientInfo } from '../../shared/request';
import { text } from '../../shared/input';
import { doc } from '../../shared/schema';
import { SESSION_COOKIE, SESSION_TTL_SECONDS, sessionToken } from './cookie';
import { toAuthUser } from './mapper';
import { signInBody } from './schema';
import * as auth from './service';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
} as const;

export const authRoutes = new Elysia({ prefix: '/api/auth', tags: ['เข้าสู่ระบบ'] })
  .post(
    '/sign-in',
    async ({ body, request, cookie, status }) => {
      if (!body) return status(400, { message: INVALID_INPUT });
      const employeeCode = text(body.employeeCode ?? body.email);
      const password = String(body.password ?? '');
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
    },
    {
      body: signInBody,
      // The sign-in page looks at the HTTP status, unlike the other forms.
      error: ({ code, status }) =>
        code === 'VALIDATION' ? status(400, { message: INVALID_INPUT }) : undefined,
      ...doc('login'),
    }
  )
  .post(
    '/sign-out',
    async ({ request, cookie }) => {
      await auth.signOut(sessionToken(request), clientInfo(request));
      cookie[SESSION_COOKIE]!.set({ ...cookieOptions, value: '', maxAge: 0 });
      return { ok: true };
    },
    doc('ออกจากระบบ')
  )
  .post(
    '/heartbeat',
    async ({ request, status }) =>
      (await auth.heartbeat(sessionToken(request))) ? { ok: true } : status(401, { ok: false }),
    doc('บอกว่ายังใช้งานอยู่')
  )
  .post(
    '/offline',
    async ({ request }) => {
      await auth.goOffline(sessionToken(request));
      return { ok: true };
    },
    doc('บอกว่าปิดหน้าจอแล้ว')
  )
  .use(authPlugin)
  .get(
    '/me',
    async ({ user, status }) =>
      user ? { user: toAuthUser(user) } : status(401, { message: 'Unauthenticated' }),
    doc('ผู้ใช้ที่ login อยู่')
  );

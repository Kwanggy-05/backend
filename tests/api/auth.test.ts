import { beforeAll, expect, test } from 'bun:test';

import { hashPassword } from '../../src/modules/auth/password';
import { call, PASSWORD, row, rows, signedIn } from './support';

const signIn = (body: unknown, headers = {}) => call(null, 'POST', '/api/auth/sign-in', body, headers);

beforeAll(async () => {
  for (const [code, hash, status] of [
    ['T-OK', hashPassword(PASSWORD), 'active'],
    ['T-SUSPENDED', hashPassword(PASSWORD), 'suspended'],
    ['T-NOPASS', '!not-set', 'active'],
  ]) {
    await rows(
      `INSERT INTO users (employee_code, full_name, password_hash, account_status, is_reporter, is_technician)
       VALUES ($1, $1, $2, $3::account_status, TRUE, TRUE)`,
      [code, hash, status]
    );
  }
});

test('sign-in sets the session cookie, marks the user online and records the login', async () => {
  const res = await signIn(
    { employeeCode: 'T-OK', password: PASSWORD },
    { 'x-forwarded-for': '10.1.2.3, 127.0.0.1', 'user-agent': 'test-agent' }
  );
  expect(res.status).toBe(200);
  expect(res.body).toEqual({
    ok: true,
    user: {
      id: expect.any(Number),
      employeeCode: 'T-OK',
      fullName: 'T-OK',
      name: 'T-OK',
      nickname: null,
      department: null,
      position: null,
      sectionId: null,
      sectionName: null,
      phone: null,
      mustChangePassword: expect.any(Boolean),
      roles: { reporter: true, technician: true, supervisor: false, admin: false },
    },
  });

  const cookie = res.headers.get('set-cookie')!;
  for (const part of ['mc_session=', 'HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=604800']) {
    expect(cookie).toContain(part);
  }
  expect(await row(`SELECT online FROM users WHERE employee_code = 'T-OK'`)).toEqual({ online: true });
  expect(
    await row(`SELECT ip_address, user_agent FROM audit_logs
               WHERE action = 'account.login' AND actor_name = 'T-OK' ORDER BY id DESC LIMIT 1`)
  ).toEqual({ ip_address: '10.1.2.3', user_agent: 'test-agent' });
});

test('the session token itself is never stored', async () => {
  const res = await signIn({ employeeCode: 'T-OK', password: PASSWORD });
  const token = res.headers.get('set-cookie')!.match(/mc_session=([^;]+)/)![1];
  expect(await rows(`SELECT 1 FROM user_sessions WHERE session_token_hash = $1`, [token])).toEqual([]);
});

test('the login form field "email" works as the employee code', async () => {
  expect((await signIn({ email: 'T-OK', password: PASSWORD })).status).toBe(200);
});

test.each([
  ['wrong password', { employeeCode: 'T-OK', password: 'nope' }, 401, 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง'],
  ['unknown user', { employeeCode: 'T-NOBODY', password: 'nope' }, 401, 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง'],
  ['no password set', { employeeCode: 'T-NOPASS', password: 'nope' }, 401, 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง'],
  ['suspended', { employeeCode: 'T-SUSPENDED', password: PASSWORD }, 403, 'บัญชีนี้ถูกระงับการใช้งาน'],
  ['missing fields', {}, 400, 'กรุณากรอกรหัสพนักงานและรหัสผ่าน'],
  ['null body', null, 400, 'ข้อมูลไม่ถูกต้อง'],
])('sign-in is refused: %s', async (_name, body, status, message) => {
  const res = await signIn(body);
  expect(res.status).toBe(status);
  expect(res.body).toEqual({ message });
  expect(res.headers.get('set-cookie')).toBeNull();
});

test('a failed sign-in is recorded', async () => {
  await signIn({ employeeCode: 'T-AUDIT', password: 'nope' });
  expect(
    await row(`SELECT actor_name, detail FROM audit_logs WHERE action = 'account.login_failed' ORDER BY id DESC LIMIT 1`)
  ).toEqual({ actor_name: 'T-AUDIT', detail: { employeeCode: 'T-AUDIT' } });
});

test('me returns the user with role and label', async () => {
  const res = await call(await signedIn('T-ME', 'reporter', 'supervisor'), 'GET', '/api/auth/me');
  expect(res.body.user).toMatchObject({ role: 'supervisor', roleLabel: 'สิทธิ์: ผู้แจ้งซ่อม + Supervisor' });
});

test.each([
  ['no cookie', ''],
  ['forged cookie', 'mc_session=forged'],
])('me and heartbeat are refused: %s', async (_name, cookie) => {
  expect((await call(null, 'GET', '/api/auth/me', undefined, { cookie })).status).toBe(401);
  expect((await call(null, 'POST', '/api/auth/heartbeat', undefined, { cookie })).status).toBe(401);
});

test('an expired session and a suspended user are signed out', async () => {
  const expired = await signedIn('T-EXPIRED', 'reporter');
  await rows(`UPDATE user_sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [expired.id]);
  expect((await call(expired, 'GET', '/api/auth/me')).status).toBe(401);

  const suspended = await signedIn('T-LATER-SUSPENDED', 'reporter');
  await rows(`UPDATE users SET account_status = 'suspended' WHERE id = $1`, [suspended.id]);
  expect((await call(suspended, 'GET', '/api/auth/me')).status).toBe(401);
});

test('offline clears the online flag and heartbeat sets it again', async () => {
  const user = await signedIn('T-PRESENCE', 'reporter');
  const online = async () => (await row(`SELECT online FROM users WHERE id = $1`, [user.id])).online;

  expect((await call(user, 'POST', '/api/auth/offline')).body).toEqual({ ok: true });
  expect(await online()).toBe(false);
  expect((await call(user, 'POST', '/api/auth/heartbeat')).body).toEqual({ ok: true });
  expect(await online()).toBe(true);
});

test('after sign-out the old cookie no longer works', async () => {
  const user = await signedIn('T-OUT', 'reporter');
  const res = await call(user, 'POST', '/api/auth/sign-out');
  expect(res.body).toEqual({ ok: true });
  expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
  expect((await call(user, 'GET', '/api/auth/me')).status).toBe(401);
});

test('sign-out and offline without a session still succeed', async () => {
  expect((await call(null, 'POST', '/api/auth/sign-out')).status).toBe(200);
  expect((await call(null, 'POST', '/api/auth/offline')).status).toBe(200);
});

import { beforeAll, expect, spyOn, test } from 'bun:test';

import pool from '../../src/db/client';
import { call, fail, routeNames, signedIn, whileInsertsFail, type Session } from './support';

/** Every API that reads data for a signed-in user. */
const READS = routeNames
  .filter((name) => name.startsWith('GET '))
  .map((name) => name.slice(4))
  .filter((path) => !['/api/auth/me', '/api/maintenance-control/db-status', '/api/maintenance-control/nas/backup'].includes(path))
  .map((path) => (path === '/api/settings/app' ? `${path}?key=x` : path));

let admin: Session;
beforeAll(async () => {
  admin = await signedIn('E-ADMIN', 'admin');
});

test('when the database fails, the user gets a general message without internal details', async () => {
  await whileInsertsFail('nas_tokens', async () => {
    expect((await call(admin, 'POST', '/api/nas-tokens', { name: 'x' })).body).toEqual(fail('สร้าง Token ไม่สำเร็จ'));
  });
  await whileInsertsFail('backup_runs', async () => {
    const res = await call(admin, 'GET', '/api/maintenance-control/backup/export');
    expect([res.status, res.body]).toEqual([500, { message: 'สำรองข้อมูลไม่สำเร็จ' }]);
  });
});

test('fields missing from the request are named, without code details', async () => {
  expect((await call(admin, 'POST', '/api/assets', {})).body).toEqual(fail('กรุณากรอกรหัสทรัพย์สินและชื่ออุปกรณ์'));
});

test.each(READS)('%s hides the details when the database fails', async (path) => {
  const original = pool.query.bind(pool) as (...args: unknown[]) => unknown;
  // Recognising the signed-in user still works; everything after that fails.
  const spy = spyOn(pool, 'query').mockImplementation(((sql: string, params?: unknown[]) =>
    /FROM user_sessions us\s+JOIN users/.test(sql) ? original(sql, params) : Promise.reject(new Error('secret detail'))) as never);
  try {
    const res = await call(admin, 'GET', path);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: expect.stringMatching(/^(เกิดข้อผิดพลาดในระบบ|สำรองข้อมูลไม่สำเร็จ)$/) });
  } finally {
    spy.mockRestore();
  }
});

test('unknown addresses and broken JSON get a clear answer', async () => {
  expect((await call(admin, 'GET', '/api/nothing-here')).status).toBe(404);
  const { app } = await import('../../src/app');
  const res = await app.handle(
    new Request('http://localhost/api/nas-tokens', {
      method: 'POST',
      headers: { cookie: admin.cookie, 'content-type': 'application/json' },
      body: '{oops',
    })
  );
  expect([res.status, await res.json()]).toEqual([400, { message: 'ข้อมูลไม่ถูกต้อง' }]);
});

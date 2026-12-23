import { beforeAll, expect, test } from 'bun:test';

import { call, fail, rows, signedIn, whileInsertsFail, type Session } from './support';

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

test('fields missing from the request do not expose code details', async () => {
  expect((await call(admin, 'POST', '/api/assets', {})).body).toEqual(fail('บันทึกอุปกรณ์ไม่สำเร็จ'));
});

test('a failing read answers with a general message', async () => {
  await rows(`ALTER TABLE spare_parts RENAME TO spare_parts_gone`);
  try {
    const res = await call(admin, 'GET', '/api/spare-parts');
    expect([res.status, res.body]).toEqual([500, { message: 'เกิดข้อผิดพลาดในระบบ' }]);
  } finally {
    await rows(`ALTER TABLE spare_parts_gone RENAME TO spare_parts`);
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

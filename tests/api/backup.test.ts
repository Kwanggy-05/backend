import { beforeAll, expect, test } from 'bun:test';

import { call, fail, row, rows, signedIn, steady, type Session } from './support';

let admin: Session;
beforeAll(async () => {
  admin = await signedIn('U-ADMIN', 'admin');
});

const EXPORT = '/api/maintenance-control/backup/export';
const NAS = '/api/maintenance-control/nas/backup';
const summary = async () => (await call(admin, 'GET', '/api/backup/summary')).body;
const nas = (headers: Record<string, string> = {}) => call(null, 'GET', NAS, undefined, headers);

test('download a backup: complete, without secrets, and recorded', async () => {
  expect(await summary()).toMatchObject({ tableCount: 19, imageCount: 8, lastBackup: null });

  const res = await call(admin, 'GET', EXPORT);
  expect(res.status).toBe(200);
  expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="maintenance-backup-\d{4}-\d{2}-\d{2}\.json"$/);
  expect(res.headers.get('cache-control')).toBe('no-store');

  // Which lists it contains and how long they are; the audit log grows with every sign-in.
  const lengths = Object.fromEntries(
    Object.entries(res.body).map(([key, value]) => [key, Array.isArray(value) ? value.length : typeof value])
  );
  expect(Object.keys(res.body)).toMatchSnapshot();
  expect(Object.values(lengths)).toContain(18);

  const text = JSON.stringify(res.body);
  for (const secret of ['password_hash', 'scrypt$', 'token_hash', 'session_token']) expect(text).not.toContain(secret);

  const run = await row(`SELECT * FROM backup_runs WHERE id = $1`, [res.headers.get('x-backup-run-id')]);
  expect(run).toMatchObject({ status: 'success', mode: 'manual', triggered_by: String(admin.id), table_counts: { tickets: 18 } });
  expect((await summary()).lastBackup).toEqual({
    finishedAt: expect.any(String),
    mode: 'manual',
    sizeBytes: Number(run.size_bytes),
  });
});

test('the NAS can pull with its token until it is revoked', async () => {
  const created = (await call(admin, 'POST', '/api/nas-tokens', { name: ' NAS ชั้น 1 ' })).body;
  expect(created).toEqual({
    ok: true,
    plaintextToken: expect.stringMatching(/^nas_[0-9a-f]{48}$/),
    item: {
      id: expect.any(String),
      name: 'NAS ชั้น 1',
      maskedToken: `${created.plaintextToken.slice(0, 10)}••••••••`,
      createdAt: expect.any(String),
      lastUsed: 'ยังไม่เคยใช้งาน',
      status: 'ใช้งานอยู่',
    },
  });
  const listed = async () => (await call(admin, 'POST', '/api/nas-tokens/refresh')).body.items.find((t: any) => t.id === created.item.id);
  expect(await listed()).toEqual(created.item);

  const token = created.plaintextToken;
  expect((await nas({ authorization: `Bearer ${token}`, 'x-forwarded-for': '10.0.0.9' })).status).toBe(200);
  expect((await nas({ 'x-nas-token': token, 'x-forwarded-for': '10.0.0.9' })).status).toBe(200);
  expect(await listed()).toMatchObject({ lastUsedIp: '10.0.0.9' });
  expect((await summary()).lastBackup.mode).toBe('auto_pull');

  expect((await call(admin, 'DELETE', `/api/nas-tokens/${created.item.id}`)).body).toEqual({ ok: true });
  expect((await nas({ authorization: `Bearer ${token}` })).status).toBe(401);
  expect(await listed()).toMatchObject({ status: 'ยกเลิกแล้ว', revokedAt: expect.any(String) });
});

test('the NAS is refused without a valid token, even with an admin session', async () => {
  expect((await nas()).status).toBe(401);
  expect((await nas({ authorization: 'Bearer nope' })).status).toBe(401);
  expect((await nas({ cookie: admin.cookie })).status).toBe(401);
});

test('token names are required and unknown tokens cannot be revoked', async () => {
  expect((await call(admin, 'POST', '/api/nas-tokens', { name: ' ' })).body).toEqual(fail('กรุณาระบุชื่อ Token'));
  expect((await call(admin, 'DELETE', '/api/nas-tokens/999999')).body).toEqual(fail('ไม่พบ Token'));
});

test('the exported data is the same, list by list', async () => {
  const { body } = await call(admin, 'GET', EXPORT);
  const digest = (value: unknown) => new Bun.CryptoHasher('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
  // Users and the audit log contain this test's own sign-in.
  const growing = /user|member|account|audit|log|exported/i;
  const contents = Object.entries(body.data ?? body).filter(([key]) => !growing.test(key));
  expect(contents.length).toBeGreaterThan(3);
  expect(contents.map(([key, value]) => [key, digest(value)])).toMatchSnapshot();
});

test('every action leaves the same records behind', async () => {
  const { audit } = await row(`SELECT max(id) AS audit FROM audit_logs`);
  const { item } = (await call(admin, 'POST', '/api/nas-tokens', { name: 'เทส' })).body;
  await call(admin, 'DELETE', `/api/nas-tokens/${item.id}`);
  await call(admin, 'DELETE', `/api/nas-tokens/${item.id}`);
  await call(admin, 'GET', EXPORT);
  expect(
    steady({
      audit: await rows(`SELECT actor_name, action, entity_type, entity_id = $2 AS about_token, detail FROM audit_logs WHERE id > $1 ORDER BY id`, [audit, item.id]),
      run: await row(
        `SELECT mode::text, status::text, regexp_replace(file_path, '\\d{4}-\\d{2}-\\d{2}', 'DATE') AS file_path, table_counts - 'audit_logs' - 'users' AS table_counts,
                image_count, image_size_bytes, error_message, duration_ms IS NOT NULL AS timed
         FROM backup_runs ORDER BY id DESC LIMIT 1`
      ),
    })
  ).toMatchSnapshot();
});

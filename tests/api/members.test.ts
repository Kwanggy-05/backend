import { beforeAll, expect, test } from 'bun:test';

import { call, fail, PASSWORD, row, rows, signedIn, steady, type Session } from './support';

let admin: Session;
let sectionId: string;

beforeAll(async () => {
  admin = await signedIn('B-ADMIN', 'admin');
  sectionId = (await row(`SELECT id FROM master_data WHERE code = 'SEC-ASRS'`)).id;
});

const NEW = {
  employeeCode: 'B-NEW',
  fullName: 'สมาชิกใหม่',
  nickname: 'ใหม่',
  department: 'คลัง',
  position: 'ช่าง',
  phone: '081-234-5678',
  password: 'Strong-pass1',
  roles: { reporter: true, technician: true },
};
const add = (fields: object = {}) => call(admin, 'POST', '/api/members', { ...NEW, sectionId, ...fields });
const signIn = (employeeCode: string, password: string) =>
  call(null, 'POST', '/api/auth/sign-in', { employeeCode, password });

test('add a member, who can then sign in and must change the password', async () => {
  const res = await add();
  expect(res.body).toEqual({
    ok: true,
    member: {
      id: expect.any(String),
      employeeCode: 'B-NEW',
      fullName: 'สมาชิกใหม่',
      nickname: 'ใหม่',
      department: 'คลัง',
      position: 'ช่าง',
      section: 'ส่วนงาน Support ASRS',
      phone: '081-234-5678',
      online: false,
      lastSeen: '-',
      accountStatus: 'ใช้งาน',
      roles: { reporter: true, technician: true, supervisor: false, admin: false },
    },
  });
  expect((await signIn('B-NEW', NEW.password)).body.user).toMatchObject({ mustChangePassword: true });
  expect((await row(`SELECT password_hash FROM users WHERE employee_code = 'B-NEW'`)).password_hash).not.toContain(NEW.password);
  expect((await add()).body).toEqual(fail('รหัสพนักงานนี้มีอยู่ในระบบแล้ว'));
});

const WEAK = 'รหัสผ่านต้องประกอบด้วย A-Z, a-z, ตัวเลข และอักขระพิเศษ';
test.each([
  ['no code', { employeeCode: '' }, 'กรุณากรอกรหัสพนักงาน'],
  ['long code', { employeeCode: 'x'.repeat(21) }, 'รหัสพนักงานต้องไม่เกิน 20 ตัวอักษร'],
  ['no name', { fullName: ' ' }, 'กรุณากรอกชื่อ-นามสกุล'],
  ['bad phone', { phone: '12345678' }, 'เบอร์โทรต้องเป็นเบอร์มือถือ 10 หลัก หรือเบอร์ภายใน 3-6 หลัก'],
  ['bad section', { sectionId: 'x' }, 'ส่วนงานไม่ถูกต้อง'],
  ['unknown section', { sectionId: '999999' }, 'ไม่พบส่วนงานที่เลือก'],
  ['short password', { password: 'Ab1-' }, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'],
  ['no capital', { password: 'strong-pass1' }, WEAK],
  ['no digit', { password: 'Strong-pass' }, WEAK],
  ['no symbol', { password: 'Strongpass1' }, WEAK],
])('adding is refused: %s', async (_name, fields, message) => {
  expect((await add({ employeeCode: 'B-BAD', ...fields })).body).toEqual(fail(message));
});

test('edit a member', async () => {
  const user = await signedIn('B-EDIT', 'reporter');
  const res = await call(admin, 'PATCH', `/api/members/${user.id}`, { employeeCode: 'B-EDIT2', fullName: ' ชื่อใหม่ ', sectionId });
  expect(res.body).toEqual({
    ok: true,
    member: {
      employeeCode: 'B-EDIT2',
      fullName: 'ชื่อใหม่',
      nickname: '',
      department: '',
      position: '',
      section: 'ส่วนงาน Support ASRS',
      phone: '',
    },
  });
  const body = { employeeCode: 'B-ADMIN', fullName: 'x' };
  expect((await call(admin, 'PATCH', `/api/members/${user.id}`, body)).body).toEqual(fail('รหัสพนักงานนี้มีอยู่ในระบบแล้ว'));
  expect((await call(admin, 'PATCH', '/api/members/999999', { ...body, employeeCode: 'B-X' })).body).toEqual(fail('ไม่พบผู้ใช้งาน'));
  expect((await call(admin, 'PATCH', '/api/members/abc', body)).body).toEqual(fail('ผู้ใช้งานไม่ถูกต้อง'));
});

test('a role change takes effect on the open session', async () => {
  const user = await signedIn('B-ROLE', 'reporter');
  const change = (body: unknown) => call(admin, 'PATCH', `/api/members/${user.id}/role`, body);
  expect((await change({ role: 'supervisor', value: true })).body).toEqual({ ok: true });
  expect((await call(user, 'GET', '/api/auth/me')).body.user.roles.supervisor).toBe(true);
  await change({ role: 'supervisor', value: false });
  expect((await call(user, 'GET', '/api/auth/me')).body.user.roles.supervisor).toBe(false);
  expect((await change({ role: 'password_hash', value: true })).body).toEqual(fail('สิทธิ์ไม่ถูกต้อง'));
  expect((await call(admin, 'PATCH', '/api/members/999999/role', { role: 'admin', value: true })).body).toEqual(fail('ไม่พบผู้ใช้งาน'));
});

test('suspending signs the member out until reactivated', async () => {
  const user = await signedIn('B-SUSPEND', 'reporter');
  const change = (status: string) => call(admin, 'PATCH', `/api/members/${user.id}/status`, { status });
  expect((await change('ระงับชั่วคราว')).body).toEqual({ ok: true });
  expect((await call(user, 'GET', '/api/auth/me')).status).toBe(401);
  expect((await signIn('B-SUSPEND', PASSWORD)).status).toBe(403);
  await change('ใช้งาน');
  expect((await signIn('B-SUSPEND', PASSWORD)).status).toBe(200);
  expect((await change('หายไป')).body).toEqual(fail('สถานะบัญชีไม่ถูกต้อง'));
});

test('resetting a password signs the member out and replaces it', async () => {
  const user = await signedIn('B-RESET', 'reporter');
  const reset = (body: unknown) => call(admin, 'POST', `/api/members/${user.id}/reset-password`, body);

  const generated = (await reset({})).body;
  expect(generated).toEqual({ ok: true, tempPassword: expect.stringMatching(/^Mc-[0-9a-f]{12}$/), memberName: 'B-RESET' });
  expect((await call(user, 'GET', '/api/auth/me')).status).toBe(401);
  expect((await signIn('B-RESET', PASSWORD)).status).toBe(401);
  expect((await signIn('B-RESET', generated.tempPassword)).body.user.mustChangePassword).toBe(true);

  expect((await reset({ newPassword: 'Chosen-pass1' })).body.tempPassword).toBe('Chosen-pass1');
  expect((await reset({ newPassword: 'short' })).body).toEqual(fail('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'));
  expect((await reset({ newPassword: 'weakpassword' })).body).toEqual(fail(WEAK));
  expect(JSON.stringify(await row(`SELECT detail FROM audit_logs WHERE action = 'user.reset_password' ORDER BY id DESC LIMIT 1`))).not.toContain(
    'Chosen-pass1'
  );
});

test('presence shows who is online', async () => {
  const user = await signedIn('B-ONLINE', 'reporter');
  const online = async () => (await call(admin, 'POST', '/api/members/presence')).body.statuses[user.id].online;
  expect(await online()).toBe(true);
  await call(user, 'POST', '/api/auth/offline');
  expect(await online()).toBe(false);

  const refreshed = (await call(admin, 'POST', '/api/members/refresh-online')).body;
  expect(refreshed.ok).toBe(true);
  expect(refreshed.members).toEqual((await call(admin, 'GET', '/api/members')).body);
});

test('every action leaves the same records behind', async () => {
  const { audit } = await row(`SELECT max(id) AS audit FROM audit_logs`);
  const { id } = (await add({ employeeCode: 'B-TRAIL', nickname: ' ', roles: { admin: true } })).body.member;
  await call(admin, 'PATCH', `/api/members/${id}`, { employeeCode: 'B-TRAIL', fullName: 'แก้', phone: ' 1234 ' });
  await call(admin, 'PATCH', `/api/members/${id}/role`, { role: 'reporter', value: true });
  await call(admin, 'PATCH', `/api/members/${id}/status`, { status: 'ระงับชั่วคราว' });
  await call(admin, 'PATCH', `/api/members/${id}/status`, { status: 'ใช้งาน' });
  await call(admin, 'POST', `/api/members/${id}/reset-password`, {});
  expect(
    steady({
      audit: await rows(`SELECT actor_name, action, entity_type, entity_id = $2 AS about_member, detail FROM audit_logs WHERE id > $1 ORDER BY id`, [audit, id]),
      member: await row(
        `SELECT employee_code, full_name, nickname, department, position, section_id, phone, account_status::text, online,
                is_reporter, is_technician, is_supervisor, is_admin, must_change_password, password_changed_at
         FROM users WHERE id = $1`,
        [id]
      ),
    })
  ).toMatchSnapshot();
});

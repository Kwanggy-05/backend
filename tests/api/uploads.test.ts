// Which files are accepted as pictures, and who can open them afterwards.
import { beforeAll, expect, test } from 'bun:test';

import { call, fail, form, photo, row, signedIn, type Session } from './support';

let user: Session;
let categoryId: string;
beforeAll(async () => {
  user = await signedIn('UPLOADER', 'reporter');
  categoryId = (await row(`SELECT id FROM master_data WHERE code = 'JOB-EL'`)).id;
});

const report = (file: File) =>
  call(user, 'POST', '/api/tickets', form({ categoryId, issue: 'ไฟดับ', photos: file }));
const pathOf = async (ticketNo: string) =>
  (await row(
    `SELECT a.file_path FROM ticket_attachments a JOIN tickets t ON t.id = a.ticket_id WHERE t.ticket_no = $1`,
    [ticketNo]
  )).file_path as string;
const file = (start: number[] | string, name: string, type: string) =>
  new File([typeof start === 'string' ? start : new Uint8Array([...start, ...Array(32).fill(0)])], name, { type });

test('an uploaded picture opens only for someone who is signed in', async () => {
  const path = await pathOf((await report(photo())).body.ticketNo);

  const stranger = await call(null, 'GET', path);
  expect(stranger.status).toBe(401);
  expect(stranger.body).toEqual({ message: 'กรุณาเข้าสู่ระบบ' });
  expect((await call({ ...user, cookie: 'mc_session=made-up' }, 'GET', path)).status).toBe(401);

  const mine = await call(user, 'GET', path);
  expect(mine.status).toBe(200);
  expect(mine.headers.get('content-type')).toContain('image/png');
  // Never kept by a cache that other people share.
  expect(mine.headers.get('cache-control')).toContain('private');
});

test('requiring a session for pictures leaves the sign-in page and the docs open', async () => {
  expect((await call(null, 'GET', '/docs')).status).toBe(200);
  expect((await call(null, 'POST', '/api/auth/sign-in', { employeeCode: 'x', password: 'y' })).status).toBe(401);
});

test.each([
  ['text', 'hello, this is not a picture'],
  ['a web page', '<html><script>alert(1)</script></html>'],
  ['a PDF', '%PDF-1.7 something'],
])('%s renamed to .png is refused', async (_what, content) => {
  const before = await row(`SELECT count(*)::int AS n FROM tickets`);
  expect((await report(file(content, 'fake.png', 'image/png'))).body).toEqual(
    fail('รองรับเฉพาะรูปภาพ JPG, PNG, WEBP, GIF, HEIC หรือ BMP')
  );
  expect(await row(`SELECT count(*)::int AS n FROM tickets`)).toEqual(before);
});

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
test.each([
  ['jpg', 'image/jpeg', [0xff, 0xd8, 0xff, 0xe0]],
  ['png', 'image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['gif', 'image/gif', ascii('GIF89a')],
  ['webp', 'image/webp', [...ascii('RIFF'), 1, 0, 0, 0, ...ascii('WEBP')]],
  ['bmp', 'image/bmp', ascii('BM')],
  ['heic', 'image/heic', [0, 0, 0, 24, ...ascii('ftypheic')]],
  ['heif', 'image/heif', [0, 0, 0, 24, ...ascii('ftypmif1')]],
])('a real %s is accepted', async (ext, type, start) => {
  const res = await report(file(start, `real.${ext}`, type));
  expect(res.body).toMatchObject({ ok: true });
  expect(await pathOf(res.body.ticketNo)).toEndWith(`.${ext}`);
});

test('a picture with the wrong ending is kept as what it really is', async () => {
  const res = await report(file([0xff, 0xd8, 0xff, 0xe0], 'phone.png', 'image/png'));
  expect(await pathOf(res.body.ticketNo)).toEndWith('.jpg');
});

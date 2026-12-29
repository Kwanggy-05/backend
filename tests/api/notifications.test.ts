import { expect, test } from 'bun:test';

import { call, fail, form, photo, rows, signedIn, type Session } from './support';

const mine = async (who: Session) =>
  (await call(who, 'GET', '/api/notifications')).body.map((n: any) => [n.title, n.read]);

test('a user sees their own and the shared notifications, newest first, and can mark them read', async () => {
  const a = await signedIn('N-A', 'reporter');
  const b = await signedIn('N-B', 'reporter');
  await rows(`DELETE FROM notifications`);
  const [forA, , shared] = await rows(
    `INSERT INTO notifications (user_id, title, created_at)
     VALUES ($1, 'for A', now() - interval '3 min'), ($2, 'for B', now() - interval '2 min'), (NULL, 'shared', now())
     RETURNING id`,
    [a.id, b.id]
  );
  expect(await mine(a)).toEqual([['shared', false], ['for A', false]]);

  // Someone else's notification stays unread.
  expect((await call(b, 'POST', `/api/notifications/${forA.id}/read`)).body).toEqual({ ok: true });
  expect(await mine(a)).toEqual([['shared', false], ['for A', false]]);

  await call(a, 'POST', `/api/notifications/${forA.id}/read`);
  expect(await mine(a)).toEqual([['shared', false], ['for A', true]]);

  // A shared notification has one read mark for everybody.
  await call(a, 'POST', `/api/notifications/${shared.id}/read`);
  expect(await mine(b)).toEqual([['shared', true], ['for B', false]]);

  expect((await call(b, 'POST', '/api/notifications/read-all')).body).toEqual({ ok: true });
  expect(await mine(b)).toEqual([['shared', true], ['for B', true]]);
  expect((await call(a, 'POST', '/api/notifications/abc/read')).body).toEqual(fail('การแจ้งเตือนไม่ถูกต้อง'));
});

test('a notification about a ticket names it by its number, others by id', async () => {
  const user = await signedIn('N-REF', 'reporter');
  const [ticket] = await rows(`SELECT id, ticket_no FROM tickets ORDER BY id LIMIT 1`);
  await rows(`DELETE FROM notifications`);
  await rows(
    `INSERT INTO notifications (user_id, title, ref_type, ref_id)
     VALUES ($1, 'ticket', 'ticket', $2), ($1, 'gone', 'ticket', 999999),
            ($1, 'transfer', 'stock_transfer', $2), ($1, 'none', NULL, NULL)`,
    [user.id, ticket.id]
  );
  const list = (await call(user, 'GET', '/api/notifications')).body;
  expect(Object.fromEntries(list.map((n: any) => [n.title, n.refId]))).toEqual({
    ticket: ticket.ticket_no,
    gone: null,
    transfer: String(ticket.id),
    none: null,
  });
});

test('approvers hear about a request, and whoever asked hears the answer', async () => {
  const tech = await signedIn('N-TECH', 'technician');
  const supervisor = await signedIn('N-SUP', 'supervisor');
  const admin = await signedIn('N-ADMIN', 'admin');
  const other = await signedIn('N-OTHER', 'technician');
  const suspended = await signedIn('N-GONE', 'admin');
  await rows(`UPDATE users SET account_status = 'suspended' WHERE id = $1`, [suspended.id]);

  const categoryId = (await rows(`SELECT id FROM master_data WHERE code = 'JOB-EL'`))[0].id;
  const { ticketNo } = (await call(tech, 'POST', '/api/tickets', form({ categoryId, issue: 'ไฟดับ', photos: photo() }))).body;
  const ticketId = (await rows(`SELECT id FROM tickets WHERE ticket_no = $1`, [ticketNo]))[0].id;
  const partId = (await call(tech, 'POST', '/api/spare-parts', form({
    code: 'N-1', name: 'ฟิวส์', unit: 'ตัว', costInput: '25', stockQty: '10', reorderPoint: '0',
  }))).body.item.id;

  /** Everything sent since the last look, by who receives it. */
  const sent = async () => {
    const list = await rows(
      `DELETE FROM notifications RETURNING user_id, title, message, ref_type, ref_id`
    );
    const everyone = [tech, supervisor, admin, other, suspended];
    return Object.fromEntries(
      everyone.flatMap((who) => {
        const mine = list.filter((n) => Number(n.user_id) === who.id);
        for (const n of mine) expect([n.ref_type, n.ref_id]).toEqual(['ticket', ticketId]);
        return mine.length ? [[who.name, mine.map((n) => `${n.title}: ${n.message}`)]] : [];
      })
    );
  };
  const ask = async (who: Session) =>
    (await call(who, 'POST', '/api/material-requests', { ticketNo, partId, qty: 2 })).body.item.id;
  const decide = (who: Session, id: string, action: string, body?: unknown) =>
    call(who, 'POST', `/api/material-requests/${id}/${action}`, body);
  await sent();

  const first = await ask(tech);
  const asked = [`ขอเบิกอะไหล่ รออนุมัติ: ${first} · ฟิวส์ 2 ตัว · ${ticketNo}`];
  expect(await sent()).toEqual({ 'N-SUP': asked, 'N-ADMIN': asked });
  await decide(supervisor, first, 'approve');
  expect(await sent()).toEqual({ 'N-TECH': [`คำขอเบิกได้รับอนุมัติ: ${first} · ฟิวส์ 2 ตัว`] });
  await decide(supervisor, first, 'issue');
  expect(await sent()).toEqual({ 'N-TECH': [`จ่ายอะไหล่แล้ว: ${first} · ฟิวส์ 2 ตัว`] });

  const second = await ask(tech);
  await sent();
  await decide(supervisor, second, 'reject', { reason: 'ของหมด' });
  expect(await sent()).toEqual({ 'N-TECH': [`คำขอเบิกไม่ได้รับอนุมัติ: ${second} · ฟิวส์ 2 ตัว · ของหมด`] });

  // Nobody is told about what they did themselves.
  const own = await ask(admin);
  expect(Object.keys(await sent())).toEqual(['N-SUP']);
  await decide(admin, own, 'approve');
  expect(await sent()).toEqual({});

  const cancel = async (who: Session) =>
    (await call(who, 'POST', `/api/tickets/${ticketNo}/cancel-request`, { reason: 'แจ้งซ้ำ' })).body.request.id;
  const review = (id: string, decision: string) => call(admin, 'POST', `/api/cancel-requests/${id}/${decision}`);

  // Only an admin can decide on these, so a supervisor is not told.
  const refused = await cancel(tech);
  expect(await sent()).toEqual({ 'N-ADMIN': [`ขอยกเลิกใบงาน รออนุมัติ: ${ticketNo} · แจ้งซ้ำ`] });
  await review(refused, 'reject');
  expect(await sent()).toEqual({ 'N-TECH': [`คำขอยกเลิกไม่ได้รับอนุมัติ: ${ticketNo} · กลับไปทำงานต่อ`] });
  const agreed = await cancel(tech);
  await sent();
  await review(agreed, 'approve');
  expect(await sent()).toEqual({ 'N-TECH': [`คำขอยกเลิกได้รับอนุมัติ: ${ticketNo} · ใบงานถูกยกเลิกแล้ว`] });
});

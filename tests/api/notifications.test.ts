import { expect, test } from 'bun:test';

import { call, fail, rows, signedIn, type Session } from './support';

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

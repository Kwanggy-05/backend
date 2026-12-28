// What the frontend receives for the seeded data, field by field.
// If a snapshot changes, the frontend sees a different answer.
import { beforeAll, expect, test } from 'bun:test';

import { call, signedIn, type Session } from './support';

let user: Session;
beforeAll(async () => {
  user = await signedIn('READER', 'reporter');
});

const get = async (path: string) => {
  const res = await call(user, 'GET', path);
  expect(res.status).toBe(200);
  return res.body;
};

/** Open tickets measure up to "now", so their times change between runs. */
const withStableOpenDurations = (tickets: any[]) =>
  tickets.map((ticket) => {
    if (ticket.status === 'closed' || ticket.status === 'cancelled') return ticket;
    return {
      ...ticket,
      durationSteps: ticket.durationSteps.map((step: any) => ({ ...step, seconds: 'NOW' })),
      totalDurationSeconds: 'NOW',
      durationHours: 'NOW',
      durationText: 'NOW',
    };
  });

test.each([
  '/api/tickets',
  '/api/tickets/form-options',
  '/api/spare-parts',
  '/api/stock-movements',
  '/api/material-requests',
  '/api/members/sections',
  '/api/master-data',
  '/api/assets',
  '/api/pm-plans',
  '/api/intelligence',
  '/api/nas-tokens',
  '/api/notifications',
])('%s', async (path) => {
  const body = await get(path);
  expect(path === '/api/tickets' ? withStableOpenDurations(body) : body).toMatchSnapshot();
});

test('/api/members', async () => {
  const members = await get('/api/members');
  expect(members.filter((m: any) => m.employeeCode !== 'READER')).toMatchSnapshot();
  expect(members.find((m: any) => m.employeeCode === 'READER')).toMatchObject({
    online: true,
    accountStatus: 'ใช้งาน',
    lastSeen: expect.stringMatching(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/),
  });
});

test('/api/audit-logs, newest first', async () => {
  const logs = await get('/api/audit-logs');
  expect(logs[0]).toMatchObject({ actor: 'READER', action: 'account.login' });
  expect(logs.slice(1)).toMatchSnapshot();
});

test('/api/branch-issue', async () => {
  const data = await get('/api/branch-issue');
  expect(data.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(data.month).toBe(data.today.slice(0, 7));
  expect(data.docs).toEqual([]);
  expect(data.parts).toEqual(await get('/api/spare-parts'));
  expect(data.initialReport.rows).toMatchSnapshot();
  expect(data.branches).toMatchSnapshot();
});

test('/api/settings/app returns the saved value, or the fallback', async () => {
  const fallback = encodeURIComponent(JSON.stringify({ techCount: 5 }));
  expect(await get(`/api/settings/app?key=nothing-here&fallback=${fallback}`)).toEqual({ techCount: 5 });
  expect((await call(user, 'GET', '/api/settings/app')).status).toBe(400);
  expect((await call(user, 'GET', '/api/settings/app?key=x&fallback=%7Bbad')).status).toBe(400);
});

test('/api/maintenance-control/db-status', async () => {
  expect(await get('/api/maintenance-control/db-status')).toEqual({ connected: true });
});

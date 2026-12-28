// Who may call what. Every API must appear in one of these tables, so a new API
// cannot be added without deciding who is allowed to use it.
import { beforeAll, expect, test } from 'bun:test';

import { call, NOT_ALLOWED, NOT_SIGNED_IN, routeNames, signedIn, type Session } from './support';

const PUBLIC = [
  'POST /api/auth/sign-in',
  'POST /api/auth/sign-out',
  'POST /api/auth/offline',
  'GET /api/maintenance-control/db-status',
];

/** Uses its own token instead of a session; covered in backup.test.ts. */
const NAS_TOKEN = ['GET /api/maintenance-control/nas/backup'];

/** Any signed-in user; without a session the answer is HTTP 401. */
const SIGNED_IN_READS = [
  'GET /api/auth/me',
  'POST /api/auth/heartbeat',
  'GET /api/tickets',
  'GET /api/spare-parts',
  'GET /api/stock-movements',
  'GET /api/branch-issue',
  'GET /api/stock/transfers/:docNo',
  'POST /api/reports/stock',
  'GET /api/reports/overview',
  'GET /api/reports/tv',
  'GET /api/reports/realtime',
  'GET /api/reports/jobs',
  'GET /api/reports/monthly-summary',
  'GET /api/reports/dashboard',
  'GET /api/reports/history',
  'GET /api/material-requests',
  'GET /api/members',
  'GET /api/members/sections',
  'GET /api/master-data',
  'GET /api/assets',
  'GET /api/pm-plans',
  'GET /api/audit-logs',
  'GET /api/intelligence',
  'GET /api/settings/app',
  'GET /api/nas-tokens',
  'GET /api/backup/summary',
];

const R = 'reporter';
const T = 'technician';
const S = 'supervisor';
const A = 'admin';
const EVERYONE = [R, T, S, A];

/** Without a session or the right role the answer is HTTP 200 with { ok: false, error }. */
const ACTIONS: Record<string, string[]> = {
  'POST /api/tickets': EVERYONE,
  'PATCH /api/tickets/:ticketNo/status': [T, A],
  'PATCH /api/tickets/:ticketNo/details': [T, A],
  'POST /api/tickets/:ticketNo/accept': [T, A],
  'POST /api/tickets/:ticketNo/assign': [S, A],
  'POST /api/tickets/:ticketNo/cancel': [A],
  'POST /api/tickets/:ticketNo/cancel-request': [T, A],
  'POST /api/cancel-requests/:id/approve': [A],
  'POST /api/cancel-requests/:id/reject': [A],
  'PUT /api/tickets/:ticketNo/expenses': [T, A],
  'POST /api/tickets/:ticketNo/repair-logs': [T, A],
  'PUT /api/tickets/:ticketNo/repair-team': [T, A],
  'PUT /api/tickets/:ticketNo/vendor': [T, A],
  'PUT /api/tickets/:ticketNo/replacement': [T, A],
  'POST /api/tickets/:ticketNo/submit-repair': [T, A],
  'POST /api/tickets/:ticketNo/inspection': EVERYONE,
  'POST /api/material-requests': [T, A],
  'POST /api/material-requests/direct-issue': [T, A],
  'POST /api/material-requests/:requestNo/approve': [S, A],
  'POST /api/material-requests/:requestNo/issue': [S, A],
  'POST /api/material-requests/:requestNo/reject': [S, A],
  'POST /api/spare-parts': [T, A],
  'PATCH /api/spare-parts/:id': [T, A],
  'POST /api/stock/receive-barcode': [T, A],
  'POST /api/stock/receive-batch': [T, A],
  'POST /api/stock/transfers': [T, A],
  'POST /api/stock/returns': [T, A],
  'POST /api/members': [A],
  'PATCH /api/members/:userId': [A],
  'PATCH /api/members/:userId/role': [A],
  'PATCH /api/members/:userId/status': [A],
  'POST /api/members/:userId/reset-password': [A],
  'POST /api/members/refresh-online': [A],
  'POST /api/members/presence': EVERYONE,
  'POST /api/master-data': [A],
  'POST /api/assets': [A],
  'POST /api/pm-plans': [A],
  'POST /api/pm-plans/generate-due': [A],
  'PUT /api/settings/manpower': [S, A],
  'POST /api/reports/line-snapshot': EVERYONE,
  'POST /api/notifications/:notificationId/read': EVERYONE,
  'POST /api/notifications/read-all': EVERYONE,
  'POST /api/nas-tokens': [A],
  'DELETE /api/nas-tokens/:tokenId': [A],
  'POST /api/nas-tokens/refresh': [A],
};

/** Answers in its own way; tested one by one below. */
const SPECIAL = [
  'GET /api/tickets/form-options',
  'GET /api/notifications',
  'GET /api/maintenance-control/backup/export',
  'GET /api/cancel-requests',
];

const MULTIPART = new Set([
  'POST /api/tickets',
  'POST /api/tickets/:ticketNo/submit-repair',
  'POST /api/tickets/:ticketNo/inspection',
  'POST /api/spare-parts',
  'POST /api/stock/transfers',
  'POST /api/stock/returns',
]);

const users: Record<string, Session> = {};

beforeAll(async () => {
  for (const role of [R, T, S, A] as const) users[role] = await signedIn(`P-${role}`, role);
});

function attempt(who: Session | null, route: string) {
  const [method, pattern] = route.split(' ') as [string, string];
  // 999999 matches no row, so an allowed call stops at "not found" or a validation message.
  const path = pattern.replace(/:[^/]+/g, '999999');
  const body = MULTIPART.has(route) ? new FormData() : method === 'GET' || method === 'DELETE' ? undefined : {};
  return call(who, method, path, body);
}

test('every API is listed exactly once', () => {
  const listed = [...PUBLIC, ...NAS_TOKEN, ...SIGNED_IN_READS, ...Object.keys(ACTIONS), ...SPECIAL];
  expect(listed.sort()).toEqual(routeNames);
});

test.each(SIGNED_IN_READS)('%s needs a session', async (route) => {
  expect((await attempt(null, route)).status).toBe(401);
});

test.each(Object.entries(ACTIONS))('%s is limited to %p', async (route, allowed) => {
  const anonymous = await attempt(null, route);
  expect(anonymous.status).toBe(200);
  expect(anonymous.body).toEqual(NOT_SIGNED_IN);

  for (const role of EVERYONE) {
    const res = await attempt(users[role]!, route);
    expect(res.status).toBe(200);
    if (allowed.includes(role)) expect(res.body).not.toEqual(NOT_ALLOWED);
    else expect(res.body).toEqual(NOT_ALLOWED);
  }
});

test('form options and notifications are empty without a session', async () => {
  expect((await call(null, 'GET', '/api/tickets/form-options')).body).toEqual({
    categories: [],
    zones: [],
    sections: [],
    assets: [],
    technicians: [],
    branches: [],
  });
  expect((await call(null, 'GET', '/api/notifications')).body).toEqual([]);
});

test('only an admin can list cancel requests', async () => {
  const path = '/api/cancel-requests';
  expect((await call(null, 'GET', path)).status).toBe(401);
  for (const role of [R, T, S]) expect((await call(users[role]!, 'GET', path)).status).toBe(403);
  expect((await call(users[A]!, 'GET', path)).status).toBe(200);
});

test('only an admin can download a backup', async () => {
  const path = '/api/maintenance-control/backup/export';
  expect((await call(null, 'GET', path)).status).toBe(401);
  for (const role of [R, T, S]) expect((await call(users[role]!, 'GET', path)).status).toBe(403);
  expect((await call(users[A]!, 'GET', path)).status).toBe(200);
});

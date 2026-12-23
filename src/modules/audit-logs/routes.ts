import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { doc } from '../../shared/schema';
import { getAuditLogs } from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const auditLogRoutes = new Elysia({ prefix: '/api/audit-logs', tags: ['ประวัติการใช้งาน'] })
  .use(authPlugin)
  .get(
    '',
    async ({ user, status }) =>
      user ? getAuditLogs() : status(401, { message: 'Unauthenticated' }),
    doc('ใครทำอะไร เมื่อไหร่')
  );

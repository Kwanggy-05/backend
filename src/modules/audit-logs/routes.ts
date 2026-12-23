import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { getAuditLogs } from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const auditLogRoutes = new Elysia({ prefix: '/api/audit-logs' })
  .use(authPlugin)
  .get('', async ({ user, status }) =>
    user ? getAuditLogs() : status(401, { message: 'Unauthenticated' })
  );

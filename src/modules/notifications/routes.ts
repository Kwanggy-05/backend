import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import * as notifications from './service';

const FAILED = 'อัปเดตการแจ้งเตือนไม่สำเร็จ';

// Read handlers must be async; see modules/tickets/routes.ts.
export const notificationRoutes = new Elysia({ prefix: '/api/notifications' })
  .use(authPlugin)
  .get('', async ({ user }) => notifications.getMyNotifications(user))
  .post('/read-all', ({ user }) =>
    respond(FAILED, () => notifications.markAllNotificationsRead(user))
  )
  .post('/:notificationId/read', ({ params, user }) =>
    respond(FAILED, () => notifications.markNotificationRead(user, params.notificationId))
  );

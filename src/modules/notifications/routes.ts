import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { doc } from '../../shared/schema';
import * as notifications from './service';

const FAILED = 'อัปเดตการแจ้งเตือนไม่สำเร็จ';

// Read handlers must be async; see modules/tickets/routes.ts.
export const notificationRoutes = new Elysia({ prefix: '/api/notifications', tags: ['แจ้งเตือน'] })
  .use(authPlugin)
  .get(
    '',
    async ({ user }) => notifications.getMyNotifications(user),
    doc('แจ้งเตือนของฉัน 30 รายการล่าสุด')
  )
  .post(
    '/read-all',
    ({ user }) => respond(FAILED, () => notifications.markAllNotificationsRead(user)),
    doc('อ่านทั้งหมดแล้ว')
  )
  .post(
    '/:notificationId/read',
    ({ params, user }) =>
      respond(FAILED, () => notifications.markNotificationRead(user, params.notificationId)),
    doc('อ่านรายการนี้แล้ว')
  );

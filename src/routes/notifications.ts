import { Elysia } from 'elysia';

import { authPlugin } from '../shared/auth-guard';
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notifications';

// ----------------------------------------------------------------------

export const notificationRoutes = new Elysia()
  .use(authPlugin)
  .get('/api/notifications', async ({ user }) => {
    return getMyNotifications(user);
  })
  .post('/api/notifications/:notificationId/read', async ({ params, user }) => {
    return markNotificationRead(user, params.notificationId);
  })
  .post('/api/notifications/read-all', async ({ user }) => {
    return markAllNotificationsRead(user);
  });

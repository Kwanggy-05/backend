import { Elysia } from 'elysia';

import { checkDatabaseConnection } from '../db/client';

export const healthRoutes = new Elysia().get('/api/maintenance-control/db-status', async () => {
  const connected = await checkDatabaseConnection();
  return { connected };
});

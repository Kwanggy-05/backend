import { Elysia } from 'elysia';

import { getDatabaseStatus } from './service';

export const healthRoutes = new Elysia().get('/api/maintenance-control/db-status', async () =>
  getDatabaseStatus()
);

import { Elysia } from 'elysia';

import { doc } from '../../shared/schema';
import { getDatabaseStatus } from './service';

export const healthRoutes = new Elysia({ tags: ['ระบบ'] }).get(
  '/api/maintenance-control/db-status',
  async () => getDatabaseStatus(),
  doc('ต่อ database ได้ไหม')
);

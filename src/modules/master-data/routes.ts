import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { createMasterData, getMasterData } from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const masterDataRoutes = new Elysia({ prefix: '/api/master-data' })
  .use(authPlugin)
  .get('', async ({ user, status }) =>
    user ? getMasterData() : status(401, { message: 'Unauthenticated' })
  )
  .post('', ({ body, user }) =>
    respond('บันทึกข้อมูลกลางไม่สำเร็จ', () => createMasterData(user, (body as object | null) ?? {}))
  );

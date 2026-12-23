import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { createAsset, getAssets } from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const assetRoutes = new Elysia({ prefix: '/api/assets' })
  .use(authPlugin)
  .get('', async ({ user, status }) =>
    user ? getAssets() : status(401, { message: 'Unauthenticated' })
  )
  .post('', ({ body, user }) =>
    respond('บันทึกอุปกรณ์ไม่สำเร็จ', () => createAsset(user, (body as object | null) ?? {}))
  );

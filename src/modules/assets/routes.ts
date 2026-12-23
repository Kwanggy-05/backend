import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { doc } from '../../shared/schema';
import { createBody } from './schema';
import { createAsset, getAssets } from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const assetRoutes = new Elysia({ prefix: '/api/assets', tags: ['เครื่องจักร'] })
  .use(authPlugin)
  .get(
    '',
    async ({ user, status }) => (user ? getAssets() : status(401, { message: 'Unauthenticated' })),
    doc('เครื่องจักรทั้งหมด')
  )
  .post(
    '',
    ({ body, user }) => respond('บันทึกอุปกรณ์ไม่สำเร็จ', () => createAsset(user, body ?? {})),
    { body: createBody, ...doc('เพิ่มเครื่องจักร') }
  );

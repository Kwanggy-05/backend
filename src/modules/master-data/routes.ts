import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { doc } from '../../shared/schema';
import { createBody } from './schema';
import { createMasterData, getMasterData } from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const masterDataRoutes = new Elysia({ prefix: '/api/master-data', tags: ['ข้อมูลกลาง'] })
  .use(authPlugin)
  .get(
    '',
    async ({ user, status }) =>
      user ? getMasterData() : status(401, { message: 'Unauthenticated' }),
    doc('ข้อมูลกลางทั้งหมด')
  )
  .post(
    '',
    ({ body, user }) => respond('บันทึกข้อมูลกลางไม่สำเร็จ', () => createMasterData(user, body ?? {})),
    { body: createBody, ...doc('เพิ่มข้อมูลกลาง') }
  );

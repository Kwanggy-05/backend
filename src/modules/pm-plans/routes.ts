import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { doc } from '../../shared/schema';
import { createBody } from './schema';
import { createPmPlan, generateDuePmTickets, getPmPlans } from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const pmPlanRoutes = new Elysia({ prefix: '/api/pm-plans', tags: ['แผน PM'] })
  .use(authPlugin)
  .get(
    '',
    async ({ user, status }) => (user ? getPmPlans() : status(401, { message: 'Unauthenticated' })),
    doc('แผน PM ทั้งหมด')
  )
  .post(
    '',
    ({ body, user }) => respond('บันทึกแผน PM ไม่สำเร็จ', () => createPmPlan(user, body ?? {})),
    { body: createBody, ...doc('เพิ่มแผน PM') }
  )
  .post(
    '/generate-due',
    ({ user }) => respond('สร้างใบงาน PM ไม่สำเร็จ', () => generateDuePmTickets(user)),
    doc('สร้างใบงานจากแผนที่ถึงกำหนด')
  );

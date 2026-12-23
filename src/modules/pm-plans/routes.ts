import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { createPmPlan, generateDuePmTickets, getPmPlans } from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const pmPlanRoutes = new Elysia({ prefix: '/api/pm-plans' })
  .use(authPlugin)
  .get('', async ({ user, status }) =>
    user ? getPmPlans() : status(401, { message: 'Unauthenticated' })
  )
  .post('', ({ body, user }) =>
    respond('บันทึกแผน PM ไม่สำเร็จ', () => createPmPlan(user, (body as object | null) ?? {}))
  )
  .post('/generate-due', ({ user }) =>
    respond('สร้างใบงาน PM ไม่สำเร็จ', () => generateDuePmTickets(user))
  );

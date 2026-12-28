import { Elysia } from 'elysia';

import { authPlugin, effectiveRole } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { doc } from '../../shared/schema';
import * as tickets from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const cancelRequestRoutes = new Elysia({
  prefix: '/api/cancel-requests',
  tags: ['คำขอยกเลิกใบงาน'],
})
  .use(authPlugin)
  .get(
    '',
    async ({ user, status }) => {
      if (!user) return status(401, { message: 'Unauthenticated' });
      if (effectiveRole(user) !== 'admin') {
        return status(403, { message: 'ไม่มีสิทธิ์ดูคำขอยกเลิกใบงาน' });
      }
      return tickets.getCancelRequests();
    },
    doc('คำขอยกเลิกใบงานทั้งหมด (Admin)')
  )
  .post(
    '/:id/approve',
    ({ params, user }) =>
      respond('อนุมัติคำขอไม่สำเร็จ', () =>
        tickets.reviewCancelRequest(user, params.id, 'approved')
      ),
    doc('Admin อนุมัติคำขอ ใบงานเป็นยกเลิกงาน')
  )
  .post(
    '/:id/reject',
    ({ params, user }) =>
      respond('ไม่อนุมัติคำขอไม่สำเร็จ', () =>
        tickets.reviewCancelRequest(user, params.id, 'rejected')
      ),
    doc('Admin ไม่อนุมัติคำขอ ใบงานกลับไปสถานะเดิม')
  );

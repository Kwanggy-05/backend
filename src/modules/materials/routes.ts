import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { doc } from '../../shared/schema';
import * as schema from './schema';
import * as materials from './service';

// Read handlers must be async; see modules/tickets/routes.ts.
export const materialRoutes = new Elysia({ prefix: '/api/material-requests', tags: ['ขอเบิกอะไหล่'] })
  .use(authPlugin)
  .get(
    '',
    async ({ user, status }) =>
      user ? materials.getMaterialRequests() : status(401, { message: 'Unauthenticated' }),
    doc('รายการขอเบิกทั้งหมด')
  )
  .post(
    '',
    ({ body, user }) =>
      respond('สร้างรายการไม่สำเร็จ', () => materials.createMaterialRequest(user, body ?? {})),
    { body: schema.createBody, ...doc('ขอเบิกอะไหล่ให้ใบงาน') }
  )
  .post(
    '/direct-issue',
    ({ body, user }) =>
      respond('เบิกอะไหล่ไม่สำเร็จ', () =>
        materials.issueMaterialRequestDirect(user, body ?? {})
      ),
    { body: schema.directIssueBody, ...doc('เบิกอะไหล่จากใบงานโดยตรง (ไม่ต้องอนุมัติ)') }
  )
  .post(
    '/:requestNo/approve',
    ({ params, user }) =>
      respond('อนุมัติไม่สำเร็จ', () => materials.approveMaterialRequest(user, params.requestNo)),
    doc('อนุมัติ (ยังไม่ตัดสต๊อก)')
  )
  .post(
    '/:requestNo/issue',
    ({ params, user }) =>
      respond('เบิก ERP ไม่สำเร็จ', () => materials.issueMaterialRequest(user, params.requestNo)),
    doc('ตัดสต๊อกรายการที่อนุมัติไว้แล้ว')
  )
  .post(
    '/:requestNo/reject',
    ({ body, params, user }) =>
      respond('ปฏิเสธรายการไม่สำเร็จ', () =>
        materials.rejectMaterialRequest(user, params.requestNo, body?.reason)
      ),
    { body: schema.rejectBody, ...doc('ปฏิเสธ') }
  );

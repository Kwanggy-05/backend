import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import * as materials from './service';

// Handlers must be async; see modules/tickets/routes.ts.
export const materialRoutes = new Elysia({ prefix: '/api/material-requests' })
  .use(authPlugin)
  .get('', async ({ user, status }) =>
    user ? materials.getMaterialRequests() : status(401, { message: 'Unauthenticated' })
  )
  .post('', ({ body, user }) =>
    respond('สร้างรายการไม่สำเร็จ', () =>
      materials.createMaterialRequest(user, (body as object | null) ?? {})
    )
  )
  .post('/:requestNo/approve', ({ params, user }) =>
    respond('อนุมัติไม่สำเร็จ', () => materials.approveMaterialRequest(user, params.requestNo))
  )
  .post('/:requestNo/issue', ({ params, user }) =>
    respond('เบิก ERP ไม่สำเร็จ', () => materials.issueMaterialRequest(user, params.requestNo))
  )
  .post('/:requestNo/reject', ({ body, params, user }) =>
    respond('ปฏิเสธรายการไม่สำเร็จ', () =>
      materials.rejectMaterialRequest(user, params.requestNo, (body as { reason?: unknown } | null)?.reason)
    )
  );

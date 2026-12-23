import { Elysia } from 'elysia';

import { authPlugin } from '../shared/auth-guard';
import {
  approveMaterialRequest,
  createMaterialRequest,
  getMaterialRequests,
  issueMaterialRequest,
  rejectMaterialRequest,
} from '../services/materials';

// ----------------------------------------------------------------------

type CreateMaterialRequestPayload = {
  ticketNo: string;
  partId: string;
  qty: number;
  note?: string;
  requesterName?: string;
};

export const materialRoutes = new Elysia()
  .use(authPlugin)
  .get('/api/material-requests', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getMaterialRequests();
  })
  .post('/api/material-requests', async ({ body, user }) => {
    return createMaterialRequest(user, (body ?? {}) as CreateMaterialRequestPayload);
  })
  .post('/api/material-requests/:requestNo/approve', async ({ params, user }) => {
    return approveMaterialRequest(user, params.requestNo);
  })
  .post('/api/material-requests/:requestNo/issue', async ({ params, user }) => {
    return issueMaterialRequest(user, params.requestNo);
  })
  .post('/api/material-requests/:requestNo/reject', async ({ body, params, user }) => {
    const { reason } = (body ?? {}) as { reason?: string };
    return rejectMaterialRequest(user, params.requestNo, reason);
  });

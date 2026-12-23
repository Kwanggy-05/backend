import type { MemberFormInput } from '../types';

import { Elysia } from 'elysia';

import { authPlugin } from '../shared/auth-guard';
import {
  createMember,
  fetchMemberPresence,
  getMembers,
  getMemberSections,
  refreshOnlineStatuses,
  resetMemberPassword,
  updateMember,
  updateMemberAccountStatus,
  updateMemberRole,
} from '../services/members';

// ----------------------------------------------------------------------

export const memberRoutes = new Elysia()
  .use(authPlugin)
  .get('/api/members', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getMembers();
  })
  .get('/api/members/sections', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getMemberSections();
  })
  .post('/api/members', async ({ body, user }) => {
    return createMember(user, (body ?? {}) as MemberFormInput);
  })
  .patch('/api/members/:userId', async ({ body, params, user }) => {
    return updateMember(user, params.userId, (body ?? {}) as MemberFormInput);
  })
  .patch('/api/members/:userId/role', async ({ body, params, user }) => {
    const { role, value } = (body ?? {}) as { role?: string; value?: boolean };
    return updateMemberRole(user, params.userId, String(role ?? ''), Boolean(value));
  })
  .patch('/api/members/:userId/status', async ({ body, params, user }) => {
    const { status } = (body ?? {}) as { status?: string };
    return updateMemberAccountStatus(user, params.userId, String(status ?? ''));
  })
  .post('/api/members/:userId/reset-password', async ({ body, params, user }) => {
    const { newPassword } = (body ?? {}) as { newPassword?: string };
    return resetMemberPassword(user, params.userId, newPassword);
  })
  .post('/api/members/refresh-online', async ({ user }) => {
    return refreshOnlineStatuses(user);
  })
  .post('/api/members/presence', async ({ user }) => {
    return fetchMemberPresence(user);
  });

import type { MemberFormInput } from './types';

import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import * as members from './service';

const UNAUTHENTICATED = { message: 'Unauthenticated' };

// Read handlers must be async; see modules/tickets/routes.ts.
export const memberRoutes = new Elysia({ prefix: '/api/members' })
  .use(authPlugin)
  .get('', async ({ user, status }) => (user ? members.getMembers() : status(401, UNAUTHENTICATED)))
  .get('/sections', async ({ user, status }) =>
    user ? members.getMemberSections() : status(401, UNAUTHENTICATED)
  )
  .post('', ({ body, user }) =>
    respond('เพิ่มบัญชีไม่สำเร็จ', () =>
      members.createMember(user, (body as Partial<MemberFormInput> | null) ?? {})
    )
  )
  .post('/refresh-online', ({ user }) =>
    respond('อัปเดตสถานะไม่สำเร็จ', () => members.refreshOnlineStatuses(user))
  )
  .post('/presence', ({ user }) =>
    respond('อัปเดตสถานะไม่สำเร็จ', () => members.getMemberPresence(user))
  )
  .patch('/:userId', ({ body, params, user }) =>
    respond('แก้ไขข้อมูลไม่สำเร็จ', () =>
      members.updateMember(user, params.userId, (body as Partial<MemberFormInput> | null) ?? {})
    )
  )
  .patch('/:userId/role', ({ body, params, user }) =>
    respond('บันทึกสิทธิ์ไม่สำเร็จ', () =>
      members.updateMemberRole(user, params.userId, (body as object | null) ?? {})
    )
  )
  .patch('/:userId/status', ({ body, params, user }) =>
    respond('บันทึกสถานะไม่สำเร็จ', () =>
      members.updateMemberAccountStatus(
        user,
        params.userId,
        (body as { status?: unknown } | null)?.status
      )
    )
  )
  .post('/:userId/reset-password', ({ body, params, user }) =>
    respond('รีเซ็ตรหัสผ่านไม่สำเร็จ', () =>
      members.resetMemberPassword(
        user,
        params.userId,
        (body as { newPassword?: unknown } | null)?.newPassword
      )
    )
  );

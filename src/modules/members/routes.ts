import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { doc } from '../../shared/schema';
import * as schema from './schema';
import * as members from './service';

const UNAUTHENTICATED = { message: 'Unauthenticated' };

// Read handlers must be async; see modules/tickets/routes.ts.
export const memberRoutes = new Elysia({ prefix: '/api/members', tags: ['สมาชิก'] })
  .use(authPlugin)
  .get(
    '',
    async ({ user, status }) => (user ? members.getMembers() : status(401, UNAUTHENTICATED)),
    doc('สมาชิกทั้งหมด')
  )
  .get(
    '/sections',
    async ({ user, status }) => (user ? members.getMemberSections() : status(401, UNAUTHENTICATED)),
    doc('ส่วนงานที่เลือกได้')
  )
  .post(
    '',
    ({ body, user }) => respond('เพิ่มบัญชีไม่สำเร็จ', () => members.createMember(user, body ?? {})),
    { body: schema.createBody, ...doc('เพิ่มสมาชิก') }
  )
  .post(
    '/refresh-online',
    ({ user }) => respond('อัปเดตสถานะไม่สำเร็จ', () => members.refreshOnlineStatuses(user)),
    doc('ปรับสถานะออนไลน์ของทุกคน')
  )
  .post(
    '/presence',
    ({ user }) => respond('อัปเดตสถานะไม่สำเร็จ', () => members.getMemberPresence(user)),
    doc('ใครออนไลน์อยู่')
  )
  .patch(
    '/:userId',
    ({ body, params, user }) =>
      respond('แก้ไขข้อมูลไม่สำเร็จ', () => members.updateMember(user, params.userId, body ?? {})),
    { body: schema.updateBody, ...doc('แก้ไขข้อมูลสมาชิก') }
  )
  .patch(
    '/:userId/role',
    ({ body, params, user }) =>
      respond('บันทึกสิทธิ์ไม่สำเร็จ', () => members.updateMemberRole(user, params.userId, body ?? {})),
    { body: schema.roleBody, ...doc('ให้หรือถอนสิทธิ์') }
  )
  .patch(
    '/:userId/status',
    ({ body, params, user }) =>
      respond('บันทึกสถานะไม่สำเร็จ', () =>
        members.updateMemberAccountStatus(user, params.userId, body?.status)
      ),
    { body: schema.statusBody, ...doc('เปิดใช้หรือระงับบัญชี') }
  )
  .post(
    '/:userId/reset-password',
    ({ body, params, user }) =>
      respond('รีเซ็ตรหัสผ่านไม่สำเร็จ', () =>
        members.resetMemberPassword(user, params.userId, body?.newPassword)
      ),
    { body: schema.passwordBody, ...doc('รีเซ็ตรหัสผ่าน') }
  );

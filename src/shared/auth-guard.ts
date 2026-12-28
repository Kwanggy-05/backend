import type { McRole, McUser } from '../types';

import { Elysia } from 'elysia';

import { sessionToken } from '../modules/auth/cookie';
import { getUserByToken } from '../modules/auth/service';
import { AppError } from './errors';

/** Gives every route in a module the signed-in user, or null. */
export const authPlugin = new Elysia({ name: 'auth' }).derive(
  { as: 'scoped' },
  async ({ request }) => ({ user: await getUserByToken(sessionToken(request)) })
);

export function effectiveRole(user: McUser | null): McRole | null {
  if (!user) return null;
  if (user.roles.admin) return 'admin';
  if (user.roles.supervisor) return 'supervisor';
  if (user.roles.technician) return 'technician';
  if (user.roles.reporter) return 'reporter';
  return null;
}

/** Who may repair tickets: technician and admin. Supervisor only assigns. */
export const REPAIR_STAFF: McRole[] = ['technician', 'admin'];
/** Who may manage stock/receive parts: technician and admin. */
export const STOCK_STAFF: McRole[] = ['technician', 'admin'];
/** Who may request or directly issue spare parts: technician and admin. */
export const MATERIAL_REQUESTERS: McRole[] = ['technician', 'admin'];
/** Who may issue/return spare parts at branches: technician and admin. */
export const BRANCH_ISSUE_STAFF: McRole[] = ['technician', 'admin'];

/** Returns the signed-in user, or stops the action when they may not do it. */
export function requireRole(user: McUser | null, allowed?: McRole[]): McUser {
  if (!user) throw new AppError('กรุณาเข้าสู่ระบบ');
  const role = effectiveRole(user);
  if (allowed && (!role || !allowed.includes(role))) {
    throw new AppError('ไม่มีสิทธิ์ดำเนินการนี้');
  }
  return user;
}

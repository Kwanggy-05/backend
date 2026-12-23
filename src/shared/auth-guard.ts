import type { McRole, McUser } from '../types';

import { Elysia } from 'elysia';

import { getCurrentUser } from '../auth';
import { AppError } from './errors';

/** Gives every route in a module the signed-in user, or null. */
export const authPlugin = new Elysia({ name: 'auth' }).derive(
  { as: 'scoped' },
  async ({ request }) => ({ user: await getCurrentUser(request) })
);

/** Who may repair tickets and handle stock: everybody except plain reporters. */
export const REPAIR_STAFF: McRole[] = ['technician', 'supervisor', 'admin'];
export const STOCK_STAFF = REPAIR_STAFF;

/** Returns the signed-in user, or stops the action when they may not do it. */
export function requireRole(user: McUser | null, allowed?: McRole[]): McUser {
  if (!user) throw new AppError('กรุณาเข้าสู่ระบบ');
  if (allowed && !allowed.some((role) => user.roles[role])) {
    throw new AppError('ไม่มีสิทธิ์ดำเนินการนี้');
  }
  return user;
}

/** Older form of requireRole, used by the services that are not modules yet. */
export function requireActor(
  user: McUser | null,
  required: McRole[] = []
): { user: McUser } | { error: string } {
  if (!user) return { error: 'กรุณาเข้าสู่ระบบ' };
  if (required.length > 0 && !required.some((role) => user.roles[role])) {
    return { error: 'ไม่มีสิทธิ์ดำเนินการนี้' };
  }
  return { user };
}

import type { McRole, McUser } from '../types';

import { Elysia } from 'elysia';

import { getCurrentUser } from '../auth';

/** Gives every route in a module the signed-in user, or null. */
export const authPlugin = new Elysia({ name: 'auth' }).derive(
  { as: 'scoped' },
  async ({ request }) => ({ user: await getCurrentUser(request) })
);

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

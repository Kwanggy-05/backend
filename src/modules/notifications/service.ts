import type { McUser } from '../../types';
import type { NotificationRow } from './repository';
import type { NotificationItem } from './types';

import pool from '../../db/client';
import { requireRole } from '../../shared/auth-guard';
import { formatBuddhistMinutes } from '../../shared/format';
import { requiredId } from '../../shared/input';
import * as repo from './repository';

const toNotification = (row: NotificationRow): NotificationItem => ({
  id: row.id,
  title: row.title,
  message: row.message ?? '',
  type: row.type ?? 'info',
  refType: row.ref_type,
  refId: row.ref_id,
  read: row.read_at !== null,
  createdAt: formatBuddhistMinutes(row.created_at) ?? '',
});

export async function getMyNotifications(user: McUser | null): Promise<NotificationItem[]> {
  return user ? (await repo.listNotifications(pool, user.id)).map(toNotification) : [];
}

export async function markNotificationRead(user: McUser | null, notificationId: string) {
  const actor = requireRole(user);
  await repo.setRead(pool, actor.id, requiredId(notificationId, 'การแจ้งเตือนไม่ถูกต้อง'));
}

export async function markAllNotificationsRead(user: McUser | null) {
  await repo.setRead(pool, requireRole(user).id, 'all');
}

import type { McUser, NotificationItem } from '../types';

import { query } from '../db/client';

import { requireActor } from '../shared/auth-guard';
import { errText } from '../shared/errors';
import { formatBuddhistMinutes } from '../shared/format';

// ----------------------------------------------------------------------

export async function getNotificationsForUser(userId: number): Promise<NotificationItem[]> {
  const res = await query<{
    id: number;
    title: string;
    message: string | null;
    type: string | null;
    ref_type: string | null;
    ref_id: number | null;
    read_at: Date | null;
    created_at: Date;
  }>(
    `SELECT id, title, message, type, ref_type, ref_id, read_at, created_at
     FROM notifications
     WHERE user_id = $1 OR user_id IS NULL
     ORDER BY created_at DESC
     LIMIT 30`,
    [userId]
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    title: row.title,
    message: row.message ?? '',
    type: row.type ?? 'info',
    refType: row.ref_type,
    refId: row.ref_id !== null ? String(row.ref_id) : null,
    read: row.read_at !== null,
    createdAt: formatBuddhistMinutes(row.created_at) ?? '',
  }));
}

// ----------------------------------------------------------------------
// Notification actions (moved from actions.ts)
// ----------------------------------------------------------------------

export async function getMyNotifications(user: McUser | null): Promise<NotificationItem[]> {
  if (!user) return [];
  return getNotificationsForUser(user.id);
}

export async function markNotificationRead(user: McUser | null, notificationId: string) {
  try {
    const actor = requireActor(user);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const id = Number(notificationId);
    if (!Number.isInteger(id)) return { ok: false as const, error: 'การแจ้งเตือนไม่ถูกต้อง' };
    await query(
      `UPDATE notifications
       SET read_at = now()
       WHERE id = $1 AND read_at IS NULL AND (user_id = $2 OR user_id IS NULL)`,
      [id, actor.user.id]
    );
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'อัปเดตการแจ้งเตือนไม่สำเร็จ') };
  }
}

export async function markAllNotificationsRead(user: McUser | null) {
  try {
    const actor = requireActor(user);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    await query(
      `UPDATE notifications
       SET read_at = now()
       WHERE read_at IS NULL AND (user_id = $1 OR user_id IS NULL)`,
      [actor.user.id]
    );
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'อัปเดตการแจ้งเตือนไม่สำเร็จ') };
  }
}

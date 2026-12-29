import type { Queryable } from '../../db/client';

type NewNotification = {
  /** null shows it to everybody. */
  userId: string | number | null;
  title: string;
  message: string;
  type: string;
  refType: string;
  refId?: string | number | null;
};

export async function insertNotification(db: Queryable, n: NewNotification) {
  await db.query(
    `INSERT INTO notifications (user_id, title, message, type, ref_type, ref_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [n.userId, n.title, n.message, n.type, n.refType, n.refId ?? null]
  );
}

/** Sends one to each active user who can decide on something, except the person who asked. */
export async function notifyApprovers(
  db: Queryable,
  approvers: 'admins' | 'supervisors and admins',
  askedBy: number,
  n: Omit<NewNotification, 'userId'>
) {
  await db.query(
    `INSERT INTO notifications (user_id, title, message, type, ref_type, ref_id)
     SELECT id, $3, $4, $5, $6, $7
     FROM users
     WHERE account_status = 'active' AND id <> $1 AND (is_admin OR ($2 AND is_supervisor))`,
    [askedBy, approvers !== 'admins', n.title, n.message, n.type, n.refType, n.refId ?? null]
  );
}

export type NotificationRow = {
  id: string;
  title: string;
  message: string | null;
  type: string | null;
  ref_type: string | null;
  ref_id: string | null;
  read_at: Date | null;
  created_at: Date;
};

/**
 * The latest 30 that are for this user or for everybody. One about a ticket gives the ticket
 * number, which is what the frontend opens a ticket by.
 */
export async function listNotifications(db: Queryable, userId: number) {
  const res = await db.query<NotificationRow>(
    `SELECT n.id, n.title, n.message, n.type, n.ref_type,
            CASE WHEN n.ref_type = 'ticket' THEN t.ticket_no ELSE n.ref_id::text END AS ref_id,
            n.read_at, n.created_at
     FROM notifications n
     LEFT JOIN tickets t ON n.ref_type = 'ticket' AND t.id = n.ref_id
     WHERE n.user_id = $1 OR n.user_id IS NULL
     ORDER BY n.created_at DESC
     LIMIT 30`,
    [userId]
  );
  return res.rows;
}

/** Marks one notification, or all of them, as read. One for everybody is then read for everybody. */
export async function setRead(db: Queryable, userId: number, id: number | 'all') {
  await db.query(
    `UPDATE notifications
     SET read_at = now()
     WHERE read_at IS NULL
       AND (user_id = $1 OR user_id IS NULL)
       AND ($2::bigint IS NULL OR id = $2)`,
    [userId, id === 'all' ? null : id]
  );
}

import type { Queryable } from '../../db/client';

type NewNotification = {
  /** null shows it to everybody. */
  userId: string | number | null;
  title: string;
  message: string;
  type: string;
  refType: string;
  refId: string | number | null;
};

export async function insertNotification(db: Queryable, n: NewNotification) {
  await db.query(
    `INSERT INTO notifications (user_id, title, message, type, ref_type, ref_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [n.userId, n.title, n.message, n.type, n.refType, n.refId]
  );
}

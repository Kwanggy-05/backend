// SQL about saved reports and the settings used in them.
import type { Queryable } from '../../db/client';

export async function findSetting(db: Queryable, key: string): Promise<unknown> {
  const res = await db.query<{ value: unknown }>(`SELECT value FROM app_settings WHERE key = $1`, [
    key,
  ]);
  return res.rows[0]?.value ?? null;
}

export async function saveManpower(db: Queryable, value: object, userId: number) {
  await db.query(
    `INSERT INTO app_settings (key, value, description, updated_by, updated_at)
     VALUES ('manpower', $1::jsonb, 'จำนวนกำลังพลสำหรับคำนวณรายงาน', $2, now())
     ON CONFLICT (key) DO UPDATE
     SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [JSON.stringify(value), userId]
  );
}

export async function insertLineReport(
  db: Queryable,
  r: {
    periodType: string | null;
    from: string | null;
    to: string | null;
    sectionId: string | null;
    filters: object;
    content: string;
    userId: number;
  }
) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO report_snapshots (
       report_type, period_type, period_from, period_to, section_id, filters, content, generated_by
     )
     VALUES ('line_summary', $1, $2::date, $3::date, $4, $5::jsonb, $6, $7)
     RETURNING id`,
    [r.periodType, r.from, r.to, r.sectionId, JSON.stringify(r.filters), r.content, r.userId]
  );
  return res.rows[0]!.id;
}

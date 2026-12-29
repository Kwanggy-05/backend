// SQL about preventive maintenance plans. Due dates are read as YYYY-MM-DD text.
import type { Queryable } from '../../db/client';

export type PlanRow = {
  id: string;
  plan_name: string;
  frequency_days: number;
  next_due: string | null;
  checklist: string | null;
  asset_code: string;
  asset_name: string;
};

const SELECT_PLAN = `
  SELECT p.id, p.plan_name, p.frequency_days, to_char(p.next_due, 'YYYY-MM-DD') AS next_due,
         p.checklist, a.asset_code, a.name AS asset_name
  FROM pm_plans p
  JOIN assets a ON a.id = p.asset_id`;

export async function listPlans(db: Queryable) {
  return (await db.query<PlanRow>(`${SELECT_PLAN} ORDER BY p.id`)).rows;
}

export async function findPlan(db: Queryable, id: string) {
  return (await db.query<PlanRow>(`${SELECT_PLAN} WHERE p.id = $1`, [id])).rows[0] ?? null;
}

/**
 * Makes other new plans of this machine wait until the transaction ends, so that two sent at
 * the same moment cannot both find the name free. Tickets of the machine are not held up.
 */
export async function lockAssetForNewPlan(db: Queryable, assetId: string) {
  await db.query('SELECT 1 FROM assets WHERE id = $1 FOR NO KEY UPDATE', [assetId]);
}

/** Whether the machine already has a plan in use with this name, in upper or lower case. */
export async function planNameTaken(db: Queryable, assetId: string, name: string) {
  const res = await db.query(
    `SELECT 1 FROM pm_plans
     WHERE asset_id = $1 AND is_active AND lower(trim(plan_name)) = lower($2)
     LIMIT 1`,
    [assetId, name]
  );
  return res.rows.length > 0;
}

export async function insertPlan(
  db: Queryable,
  p: {
    assetId: string;
    name: string;
    frequency: number;
    nextDue: string | null;
    checklist: string | null;
    createdBy: number;
  }
) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO pm_plans (asset_id, plan_name, frequency_days, next_due, checklist, created_by)
     VALUES ($1, $2, $3, $4::date, $5, $6)
     RETURNING id`,
    [p.assetId, p.name, p.frequency, p.nextDue, p.checklist, p.createdBy]
  );
  return res.rows[0]!.id;
}

export type DuePlanRow = PlanRow & {
  asset_id: string;
  zone_id: string | null;
  location_name: string | null;
};

/** Finds the plans due today or earlier and holds them, so nobody can process them twice. */
export async function lockDuePlans(db: Queryable) {
  const res = await db.query<DuePlanRow>(
    `SELECT p.id, p.plan_name, p.frequency_days, to_char(p.next_due, 'YYYY-MM-DD') AS next_due,
            p.checklist, p.asset_id, a.asset_code, a.name AS asset_name, a.zone_id,
            loc.name AS location_name
     FROM pm_plans p
     JOIN assets a ON a.id = p.asset_id
     LEFT JOIN master_data loc ON loc.id = a.location_id
     WHERE p.is_active AND p.next_due IS NOT NULL AND p.next_due <= CURRENT_DATE
     ORDER BY p.id
     FOR UPDATE OF p`
  );
  return res.rows;
}

/** Moves a plan to its first date after today, keeping its rhythm. Returns the new date. */
export async function advancePlan(db: Queryable, id: string) {
  const res = await db.query<{ next_due: string }>(
    `UPDATE pm_plans p
     SET next_due = (
           SELECT gs::date
           FROM generate_series(
             p.next_due::timestamp,
             (CURRENT_DATE + p.frequency_days + 1)::timestamp,
             make_interval(days => p.frequency_days)
           ) AS gs
           WHERE gs::date > CURRENT_DATE
           ORDER BY gs
           LIMIT 1
         ),
         updated_at = now()
     WHERE p.id = $1
     RETURNING to_char(next_due, 'YYYY-MM-DD') AS next_due`,
    [id]
  );
  return res.rows[0]!.next_due;
}

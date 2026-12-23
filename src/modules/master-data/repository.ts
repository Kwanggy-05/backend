// SQL about the lists that the rest of the system chooses from: places, zones, job types and so on.
import type { Queryable } from '../../db/client';

export type GroupCode =
  | 'location'
  | 'zone'
  | 'job_category'
  | 'issue_topic'
  | 'unit'
  | 'department'
  | 'position'
  | 'section'
  | 'breakdown_group'
  | 'part_category';

export type MasterDataRow = {
  id: string;
  group_code: GroupCode;
  code: string;
  name: string;
  parent_code: string | null;
  sort_order: number;
};

type Entry = { id: string; code: string; name: string };

export async function listMasterData(db: Queryable) {
  const res = await db.query<MasterDataRow>(
    `SELECT m.id, m.group_code, m.code, m.name, p.code AS parent_code, m.sort_order
     FROM master_data m
     LEFT JOIN master_data p ON p.id = m.parent_id
     ORDER BY m.group_code, m.sort_order, m.code`
  );
  return res.rows;
}

export async function findById(db: Queryable, group: GroupCode, id: number) {
  const res = await db.query<Entry & { is_active: boolean }>(
    `SELECT id, code, name, is_active FROM master_data WHERE id = $1 AND group_code = $2`,
    [id, group]
  );
  return res.rows[0] ?? null;
}

export async function findByCode(db: Queryable, group: GroupCode, code: string) {
  const res = await db.query<Entry>(
    `SELECT id, code, name FROM master_data WHERE group_code = $1 AND code = $2`,
    [group, code]
  );
  return res.rows[0] ?? null;
}

export async function findActiveByName(db: Queryable, group: GroupCode, name: string) {
  const res = await db.query<Entry>(
    `SELECT id, code, name FROM master_data
     WHERE group_code = $1 AND name = $2 AND is_active
     ORDER BY id LIMIT 1`,
    [group, name]
  );
  return res.rows[0] ?? null;
}

/** Returns the new id, or null when the code is already taken in this group. */
export async function insertEntry(
  db: Queryable,
  e: { group: GroupCode; code: string; name: string; parentId: string | null; order: number }
) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO master_data (group_code, code, name, parent_id, sort_order)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (group_code, code) DO NOTHING
     RETURNING id`,
    [e.group, e.code, e.name, e.parentId, e.order]
  );
  return res.rows[0]?.id ?? null;
}

/** Adds an entry that was typed as free text; its code is the start of its name. */
export async function insertFromName(db: Queryable, group: GroupCode, name: string) {
  const res = await db.query<Entry>(
    `INSERT INTO master_data (group_code, code, name, sort_order)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (group_code, code) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, code, name`,
    [group, name.slice(0, 50), name]
  );
  return res.rows[0]!;
}

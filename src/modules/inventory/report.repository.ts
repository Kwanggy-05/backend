// SQL behind the stock report. An empty search matches everything.
import type { Queryable } from '../../db/client';
import type { MovementRow, MovementType } from './parts.repository';

type Range = { from: string; to: string };

export const OUTGOING: MovementType[] = ['issue', 'branch_issue', 'loan_out', 'assembly_out'];

const pattern = (search: string) => (search ? `%${search}%` : '');

const MOVEMENTS_IN_RANGE = `
  FROM stock_movements m
  LEFT JOIN spare_parts p ON p.id = m.part_id
  WHERE (m.occurred_at AT TIME ZONE 'Asia/Bangkok')::date BETWEEN $1::date AND $2::date
    AND ($3 = '' OR p.code ILIKE $3 OR m.part_name ILIKE $3)`;

export async function sumStock(db: Queryable, search: string) {
  const res = await db.query<{ sku_count: number; qty: number; value: string }>(
    `SELECT COUNT(*)::int AS sku_count,
            COALESCE(SUM(stock_qty), 0)::int AS qty,
            COALESCE(SUM(stock_qty * cost_per_unit), 0) AS value
     FROM spare_parts
     WHERE is_active
       AND ($1 = '' OR code ILIKE $1 OR name ILIKE $1)`,
    [pattern(search)]
  );
  return res.rows[0]!;
}

export async function sumMovements(db: Queryable, range: Range, search: string) {
  const res = await db.query<{ received: number; issued: number }>(
    `SELECT
       COALESCE(SUM(m.quantity_change) FILTER (WHERE m.movement_type = 'receive'), 0)::int AS received,
       COALESCE(SUM(ABS(m.quantity_change)) FILTER (WHERE m.movement_type::text = ANY($4)), 0)::int AS issued
     ${MOVEMENTS_IN_RANGE}`,
    [range.from, range.to, pattern(search), OUTGOING]
  );
  return res.rows[0]!;
}

export type StockRow = {
  id: string;
  code: string;
  name: string;
  unit: string;
  stock_qty: number;
  reorder_point: number;
  cost_per_unit: string;
  value: string;
};

export async function listStock(db: Queryable, search: string) {
  const res = await db.query<StockRow>(
    `SELECT id, code, name, unit, stock_qty, reorder_point, cost_per_unit,
            (stock_qty * cost_per_unit) AS value
     FROM spare_parts
     WHERE is_active
       AND ($1 = '' OR code ILIKE $1 OR name ILIKE $1)
     ORDER BY code`,
    [pattern(search)]
  );
  return res.rows;
}

export type MovementReportRow = MovementRow & { part_code: string | null; unit: string | null };

/** The latest 300 movements; types null means all of them. */
export async function listMovementsInRange(
  db: Queryable,
  range: Range,
  search: string,
  types: MovementType[] | null
) {
  const res = await db.query<MovementReportRow>(
    `SELECT m.id, m.occurred_at, p.code AS part_code, m.part_name, p.unit,
            m.movement_type::text AS movement_type, m.quantity_change,
            m.balance_after, m.ref_doc, m.actor_name
     ${MOVEMENTS_IN_RANGE}
       AND ($4::text[] IS NULL OR m.movement_type::text = ANY($4))
     ORDER BY m.occurred_at DESC
     LIMIT 300`,
    [range.from, range.to, pattern(search), types]
  );
  return res.rows;
}

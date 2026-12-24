// SQL about spare parts and every change to their stock.
//
// PostgreSQL returns bigint ids and numeric amounts as text, so they are strings here.
import type { McUser } from '../../types';
import type { Queryable } from '../../db/client';
import type { SparePartPriceMode } from './pricing';

export type PartRow = {
  id: string;
  code: string;
  barcode: string | null;
  name: string;
  unit: string;
  cost_per_unit: string;
  cost_incl_vat: string;
  price_mode: string;
  vat_rate: string | null;
  reorder_point: number;
  stock_qty: number;
  category_name: string | null;
  image_url: string | null;
  erp_material_code: string | null;
  supplier_name: string | null;
  storage_location: string | null;
  is_external_purchase: boolean;
};

export type MovementType =
  | 'receive'
  | 'issue'
  | 'branch_issue'
  | 'loan_out'
  | 'assembly_out'
  | 'return_in'
  | 'cancel_in'
  | 'adjust';

export type MovementRow = {
  id: string;
  occurred_at: Date;
  part_name: string;
  movement_type: MovementType;
  quantity_change: number;
  balance_after: number;
  ref_doc: string | null;
  actor_name: string;
};

const SELECT_PART = `
  SELECT p.id, p.code, p.barcode, p.name, p.unit, p.cost_per_unit, p.cost_incl_vat,
         p.price_mode, p.vat_rate, p.reorder_point, p.stock_qty, m.name AS category_name,
         p.image_url, p.erp_material_code, p.supplier_name, p.storage_location,
         p.is_external_purchase
  FROM spare_parts p
  LEFT JOIN master_data m ON m.id = p.category_id`;

const MOVEMENT_COLUMNS = `id, occurred_at, part_name, movement_type::text AS movement_type,
  quantity_change, balance_after, ref_doc, actor_name`;

// ---------------------------------------------------------------- reading

export async function listParts(db: Queryable) {
  return (await db.query<PartRow>(`${SELECT_PART} ORDER BY p.code`)).rows;
}

export async function listMovements(db: Queryable) {
  const res = await db.query<MovementRow>(
    `SELECT ${MOVEMENT_COLUMNS} FROM stock_movements ORDER BY occurred_at DESC`
  );
  return res.rows;
}

/** Finds a part by barcode or code and holds it until the transaction ends. */
export async function lockPartByCode(db: Queryable, code: string) {
  const res = await db.query<PartRow>(
    `${SELECT_PART}
     WHERE (p.barcode = $1 OR p.code = $1) AND p.is_active
     LIMIT 1
     FOR UPDATE OF p`,
    [code]
  );
  return res.rows[0] ?? null;
}

/** Holds several parts. Always in the same order, so two documents cannot block each other. */
export async function lockParts(db: Queryable, ids: number[]) {
  const res = await db.query<PartRow>(
    `${SELECT_PART}
     WHERE p.id = ANY($1::bigint[]) AND p.is_active
     ORDER BY p.id
     FOR UPDATE OF p`,
    [ids]
  );
  return res.rows;
}

export async function findPart(db: Queryable, id: string | number) {
  return (await db.query<PartRow>(`${SELECT_PART} WHERE p.id = $1`, [id])).rows[0] ?? null;
}

export async function lockPartById(db: Queryable, id: number) {
  const res = await db.query<PartRow>(
    `${SELECT_PART}
     WHERE p.id = $1 AND p.is_active
     FOR UPDATE OF p`,
    [id]
  );
  return res.rows[0] ?? null;
}

export async function partCategoryExists(db: Queryable, id: number) {
  const res = await db.query(
    `SELECT 1 FROM master_data WHERE id = $1 AND group_code = 'part_category' AND is_active`,
    [id]
  );
  return res.rows.length > 0;
}

/** A part that already uses this code or barcode, ignoring one part when editing it. */
export async function findDuplicate(
  db: Queryable,
  code: string,
  barcode: string | null,
  excludeId: number | null = null
) {
  const res = await db.query<{ code: string }>(
    `SELECT code FROM spare_parts
     WHERE (code = $1 OR ($2::text IS NOT NULL AND barcode = $2))
       AND ($3::bigint IS NULL OR id <> $3)
     LIMIT 1`,
    [code, barcode, excludeId]
  );
  return res.rows[0] ?? null;
}

/** The lock lasts until the transaction ends, so two new parts never get the same code. */
export async function nextPartCode(db: Queryable) {
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('spare_part_code')::bigint)`);
  const res = await db.query<{ last: number }>(
    `SELECT COALESCE(MAX(SUBSTRING(code FROM 4)::int), 0)::int AS last
     FROM spare_parts
     WHERE code ~ '^SP-[0-9]+$'`
  );
  return `SP-${String(res.rows[0]!.last + 1).padStart(5, '0')}`;
}

// ---------------------------------------------------------------- writing

export type NewPart = {
  code: string;
  barcode: string | null;
  name: string;
  unit: string;
  costPerUnit: number;
  costInclVat: number;
  priceMode: SparePartPriceMode;
  vatRate: number | null;
  reorderPoint: number;
  categoryId: number | null;
  erpMaterialCode: string | null;
  supplierName: string | null;
  storageLocation: string;
  isExternalPurchase: boolean;
  imageUrl: string | null;
};

/** Adds a part without stock; its opening stock is a movement like any other. */
export async function insertPart(db: Queryable, p: NewPart) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO spare_parts (
       code, barcode, name, unit, cost_per_unit, cost_incl_vat, price_mode, vat_rate,
       reorder_point, stock_qty, category_id, erp_material_code, supplier_name,
       storage_location, is_external_purchase, image_url
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10, $11, $12, $13, $14, $15)
     RETURNING id`,
    [
      p.code,
      p.barcode,
      p.name,
      p.unit,
      p.costPerUnit,
      p.costInclVat,
      p.priceMode,
      p.vatRate,
      p.reorderPoint,
      p.categoryId,
      p.erpMaterialCode,
      p.supplierName,
      p.storageLocation,
      p.isExternalPurchase,
      p.imageUrl,
    ]
  );
  return res.rows[0]!.id;
}

export async function updatePart(db: Queryable, id: number, p: NewPart) {
  await db.query(
    `UPDATE spare_parts
     SET code = $2, barcode = $3, name = $4, unit = $5, cost_per_unit = $6, cost_incl_vat = $7,
         price_mode = $8, vat_rate = $9, reorder_point = $10, category_id = $11,
         erp_material_code = $12, supplier_name = $13, storage_location = $14,
         is_external_purchase = $15, image_url = $16, updated_at = now()
     WHERE id = $1`,
    [
      id,
      p.code,
      p.barcode,
      p.name,
      p.unit,
      p.costPerUnit,
      p.costInclVat,
      p.priceMode,
      p.vatRate,
      p.reorderPoint,
      p.categoryId,
      p.erpMaterialCode,
      p.supplierName,
      p.storageLocation,
      p.isExternalPurchase,
      p.imageUrl,
    ]
  );
}

/**
 * The only place that changes stock: the quantity and its movement are always written together.
 * Returns null when the part does not exist.
 */
export async function moveStock(
  db: Queryable,
  move: {
    partId: string | number;
    partName: string;
    type: MovementType;
    /** Positive comes in, negative goes out. */
    change: number;
    refDoc: string;
    by: McUser;
    note?: string;
    occurredAt?: Date;
  }
) {
  const updated = await db.query<{ stock_qty: number }>(
    `UPDATE spare_parts
     SET stock_qty = stock_qty + $2, updated_at = now()
     WHERE id = $1
     RETURNING stock_qty`,
    [move.partId, move.change]
  );
  if (!updated.rows[0]) return null;

  const res = await db.query<MovementRow>(
    `INSERT INTO stock_movements (
       part_id, part_name, movement_type, quantity_change, balance_after,
       ref_doc, actor_id, actor_name, note, occurred_at
     )
     VALUES ($1, $2, $3::stock_movement_type, $4, $5, $6, $7, $8, $9, COALESCE($10, now()))
     RETURNING ${MOVEMENT_COLUMNS}`,
    [
      move.partId,
      move.partName,
      move.type,
      move.change,
      updated.rows[0].stock_qty,
      move.refDoc,
      move.by.id,
      move.by.fullName,
      move.note ?? null,
      move.occurredAt ?? null,
    ]
  );
  return res.rows[0]!;
}

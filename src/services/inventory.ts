import type {
  McUser,
  BranchIssueInitialData,
  BranchTransferDocView,
  BranchTransferItemView,
  SparePartItem,
  StockMovement,
  StockReportData,
  StockReportFilters,
  StockReportRow,
} from '../types';

import type { PoolClient } from 'pg';

import { query, withTransaction } from '../db/client';
import { ALL_BRANCHES, isKnownBranch } from '../lib/branches';
import { calculatePartCost, DEFAULT_STORAGE_LOCATION, type SparePartPriceMode } from '../lib/spare-part-pricing';

import { audit } from '../shared/audit';
import { requireActor } from '../shared/auth-guard';
import { nextReturnDocNo, nextStockReceiveRef, nextTransferDocNo } from '../shared/doc-number';
import { AppError, errText } from '../shared/errors';
import { formFile, formFiles, formString, isFileEntry } from '../shared/form-data';
import { formatBuddhistFull, formatBuddhistMinutes, parseLocalDateTime } from '../shared/format';
import { saveImageFile, validateImageFile } from '../shared/uploads';

// ----------------------------------------------------------------------

const MOVEMENT_TO_THAI: Record<string, string> = {
  receive: 'รับเข้า',
  issue: 'เบิกใช้',
  branch_issue: 'จ่ายสาขา',
  loan_out: 'ยืมทดสอบ',
  assembly_out: 'นำไปประกอบ',
  return_in: 'คืนคลัง',
  cancel_in: 'ยกเลิกใบเบิก',
  adjust: 'ปรับยอด',
};

export async function getSpareParts(): Promise<SparePartItem[]> {
  const res = await query<{
    id: number;
    code: string;
    barcode: string | null;
    name: string;
    unit: string;
    cost_per_unit: string | number;
    cost_incl_vat: string | number;
    price_mode: string;
    vat_rate: string | number | null;
    reorder_point: number;
    stock_qty: number;
    category_name: string | null;
    image_url: string | null;
    erp_material_code: string | null;
    supplier_name: string | null;
    storage_location: string | null;
    is_external_purchase: boolean;
  }>(
    `SELECT p.id, p.code, p.barcode, p.name, p.unit, p.cost_per_unit, p.cost_incl_vat,
            p.price_mode, p.vat_rate, p.reorder_point, p.stock_qty, m.name AS category_name,
            p.image_url, p.erp_material_code, p.supplier_name, p.storage_location,
            p.is_external_purchase
     FROM spare_parts p
     LEFT JOIN master_data m ON m.id = p.category_id
     ORDER BY p.code`
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    code: row.code,
    barcode: row.barcode ?? '',
    name: row.name,
    unit: row.unit,
    costPerUnit: Number(row.cost_per_unit),
    reorderPoint: row.reorder_point,
    stockQty: row.stock_qty,
    category: row.category_name ?? '',
    imageUrl: row.image_url ?? '',
    erpMaterialCode: row.erp_material_code ?? '',
    supplierName: row.supplier_name ?? '',
    storageLocation: row.storage_location ?? 'คลังพื้นห้องเทคนิค',
    isExternalPurchase: row.is_external_purchase,
    priceMode: row.price_mode === 'incl' ? 'incl' : 'excl',
    vatRate: row.vat_rate === null ? null : Number(row.vat_rate),
    costInclVat: Number(row.cost_incl_vat),
  }));
}

export async function getStockMovements(): Promise<StockMovement[]> {
  const res = await query<{
    id: number;
    occurred_at: Date;
    part_name: string;
    movement_type: string;
    quantity_change: number;
    balance_after: number;
    ref_doc: string | null;
    actor_name: string;
  }>(
    `SELECT id, occurred_at, part_name, movement_type, quantity_change,
            balance_after, ref_doc, actor_name
     FROM stock_movements
     ORDER BY occurred_at DESC`
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    timestamp: formatBuddhistMinutes(row.occurred_at) ?? '',
    partName: row.part_name,
    type: (MOVEMENT_TO_THAI[row.movement_type] ?? row.movement_type) as StockMovement['type'],
    change: row.quantity_change,
    balance: row.balance_after,
    refDoc: row.ref_doc ?? '-',
    actor: row.actor_name,
  }));
}

// ----------------------------------------------------------------------
// Stock reports
// ----------------------------------------------------------------------

function todayBangkok() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function normalizeDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value;
}

function resolveReportRange(filters: StockReportFilters) {
  const today = todayBangkok();
  if (filters.period === 'day') {
    const date = normalizeDate(filters.date) ?? today;
    return { from: date, to: date };
  }
  if (filters.period === 'monthly') {
    const month = /^\d{4}-\d{2}$/.test(filters.month ?? '') ? filters.month! : today.slice(0, 7);
    const [y, m] = month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` };
  }
  if (filters.period === 'years') {
    const month = /^\d{4}-\d{2}$/.test(filters.month ?? '') ? filters.month! : today.slice(0, 7);
    const year = month.slice(0, 4);
    return { from: `${year}-01-01`, to: `${year}-12-31` };
  }
  let from = normalizeDate(filters.from) ?? `${today.slice(0, 7)}-01`;
  let to = normalizeDate(filters.to) ?? today;
  if (from > to) [from, to] = [to, from];
  return { from, to };
}

export async function getStockReport(filters: StockReportFilters): Promise<StockReportData> {
  const search = (filters.search ?? '').trim();
  const searchParam = search ? `%${search}%` : '';
  const range = resolveReportRange(filters);

  const [partsSummaryRes, movementsSummaryRes] = await Promise.all([
    query<{
      sku_count: number;
      total_stock_qty: number;
      total_stock_value: string;
    }>(
      `SELECT COUNT(*)::int AS sku_count,
              COALESCE(SUM(stock_qty), 0)::int AS total_stock_qty,
              COALESCE(SUM(stock_qty * cost_per_unit), 0) AS total_stock_value
       FROM spare_parts
       WHERE is_active
         AND ($1 = '' OR code ILIKE $1 OR name ILIKE $1)`,
      [searchParam]
    ),
    query<{ received_qty: number; issued_qty: number }>(
      `SELECT
         COALESCE(SUM(quantity_change) FILTER (WHERE movement_type = 'receive'), 0)::int AS received_qty,
         COALESCE(SUM(ABS(quantity_change)) FILTER (
           WHERE movement_type IN ('issue', 'branch_issue', 'loan_out', 'assembly_out')
         ), 0)::int AS issued_qty
       FROM stock_movements m
       LEFT JOIN spare_parts p ON p.id = m.part_id
       WHERE (m.occurred_at AT TIME ZONE 'Asia/Bangkok')::date BETWEEN $1::date AND $2::date
         AND ($3 = '' OR p.code ILIKE $3 OR m.part_name ILIKE $3)`,
      [range.from, range.to, searchParam]
    ),
  ]);

  let rows: StockReportRow[] = [];

  if (filters.tab === 'stock') {
    const res = await query<{
      id: number;
      code: string;
      name: string;
      unit: string;
      stock_qty: number;
      reorder_point: number;
      cost_per_unit: string;
      value: string;
    }>(
      `SELECT id, code, name, unit, stock_qty, reorder_point, cost_per_unit,
              (stock_qty * cost_per_unit) AS value
       FROM spare_parts
       WHERE is_active
         AND ($1 = '' OR code ILIKE $1 OR name ILIKE $1)
       ORDER BY code`,
      [searchParam]
    );
    rows = res.rows.map((row) => ({
      key: `part-${row.id}`,
      date: '-',
      code: row.code,
      name: row.name,
      unit: row.unit,
      movementType: 'คงเหลือ',
      qty: row.stock_qty,
      change: 0,
      balance: row.stock_qty,
      stockQty: row.stock_qty,
      reorderPoint: row.reorder_point,
      costPerUnit: Number(row.cost_per_unit),
      value: Number(row.value),
      refDoc: '-',
      actor: '-',
    }));
  } else {
    const typeFilter =
      filters.tab === 'in'
        ? `AND m.movement_type = 'receive'`
        : filters.tab === 'out'
          ? `AND m.movement_type IN ('issue', 'branch_issue', 'loan_out', 'assembly_out')`
          : '';
    const res = await query<{
      id: number;
      occurred_at: Date;
      part_code: string | null;
      part_name: string;
      unit: string | null;
      movement_type: string;
      quantity_change: number;
      balance_after: number;
      ref_doc: string | null;
      actor_name: string;
    }>(
      `SELECT m.id, m.occurred_at, p.code AS part_code, m.part_name, p.unit,
              m.movement_type::text AS movement_type, m.quantity_change,
              m.balance_after, m.ref_doc, m.actor_name
       FROM stock_movements m
       LEFT JOIN spare_parts p ON p.id = m.part_id
       WHERE (m.occurred_at AT TIME ZONE 'Asia/Bangkok')::date BETWEEN $1::date AND $2::date
         AND ($3 = '' OR p.code ILIKE $3 OR m.part_name ILIKE $3)
         ${typeFilter}
       ORDER BY m.occurred_at DESC
       LIMIT 300`,
      [range.from, range.to, searchParam]
    );
    rows = res.rows.map((row) => {
      const qty =
        filters.tab === 'out' ? Math.abs(row.quantity_change) : row.quantity_change;
      return {
        key: `mv-${row.id}`,
        date: formatBuddhistMinutes(row.occurred_at) ?? '',
        code: row.part_code ?? '-',
        name: row.part_name,
        unit: row.unit ?? '-',
        movementType: MOVEMENT_TO_THAI[row.movement_type] ?? row.movement_type,
        qty,
        change: row.quantity_change,
        balance: row.balance_after,
        stockQty: row.balance_after,
        reorderPoint: 0,
        costPerUnit: 0,
        value: 0,
        refDoc: row.ref_doc ?? '-',
        actor: row.actor_name,
      };
    });
  }

  const partsSummary = partsSummaryRes.rows[0];
  const movementsSummary = movementsSummaryRes.rows[0];

  return {
    range,
    summary: {
      skuCount: Number(partsSummary?.sku_count ?? 0),
      totalStockQty: Number(partsSummary?.total_stock_qty ?? 0),
      receivedQty: Number(movementsSummary?.received_qty ?? 0),
      issuedQty: Number(movementsSummary?.issued_qty ?? 0),
      totalStockValue: Number(partsSummary?.total_stock_value ?? 0),
    },
    rows,
  };
}

export async function getBranchIssueInitialData(): Promise<BranchIssueInitialData> {
  const today = todayBangkok();
  const month = today.slice(0, 7);
  const [parts, docsRes, itemsRes, initialReport] = await Promise.all([
    getSpareParts(),
    query<{
      id: number;
      doc_no: string;
      mode: 'branch' | 'loan' | 'assembly';
      source_branch_name: string;
      dest_branch_name: string;
      source_address: string | null;
      transfer_at: Date;
      keyer_name: string;
      sender_name: string | null;
      receiver_name: string | null;
      note: string | null;
      status: 'draft' | 'confirmed' | 'cancelled';
      total_qty: number;
      total_amount: string;
    }>(
      `SELECT id, doc_no, mode::text AS mode, source_branch_name, dest_branch_name,
              source_address, transfer_at, keyer_name, sender_name, receiver_name,
              note, status::text AS status, total_qty, total_amount
       FROM stock_transfer_docs
       ORDER BY created_at DESC
       LIMIT 50`
    ),
    query<{
      id: number;
      doc_id: number;
      part_id: number | null;
      part_code: string;
      part_name: string;
      barcode: string | null;
      qty: number;
      unit: string;
      unit_cost: string;
      amount: string;
    }>(
      `SELECT id, doc_id, part_id, part_code, part_name, barcode, qty, unit, unit_cost, amount
       FROM stock_transfer_items
       ORDER BY id`
    ),
    getStockReport({ tab: 'stock', period: 'monthly', month }),
  ]);

  const itemsByDoc = new Map<number, BranchTransferItemView[]>();
  for (const item of itemsRes.rows) {
    const list = itemsByDoc.get(item.doc_id) ?? [];
    list.push({
      id: String(item.id),
      partId: item.part_id !== null ? String(item.part_id) : '',
      partCode: item.part_code,
      partName: item.part_name,
      barcode: item.barcode ?? '',
      qty: item.qty,
      unit: item.unit,
      unitCost: Number(item.unit_cost),
      amount: Number(item.amount),
    });
    itemsByDoc.set(item.doc_id, list);
  }

  const docs: BranchTransferDocView[] = docsRes.rows.map((row) => ({
    id: String(row.id),
    docNo: row.doc_no,
    mode: row.mode,
    sourceBranchName: row.source_branch_name,
    destBranchName: row.dest_branch_name,
    sourceAddress: row.source_address ?? '',
    transferAt: formatBuddhistFull(row.transfer_at) ?? '',
    keyerName: row.keyer_name,
    senderName: row.sender_name ?? '',
    receiverName: row.receiver_name ?? '',
    note: row.note ?? '',
    status: row.status,
    totalQty: row.total_qty,
    totalAmount: Number(row.total_amount),
    items: itemsByDoc.get(row.id) ?? [],
  }));

  return {
    branches: ALL_BRANCHES.map((name, index) => ({
      id: String(index + 1),
      code: '',
      name,
    })),
    parts,
    docs,
    initialReport,
    today,
    month,
  };
}


// ----------------------------------------------------------------------
// Inventory actions (moved from actions.ts)
// ----------------------------------------------------------------------

const TRANSFER_MOVEMENT_TYPE: Record<'branch' | 'loan' | 'assembly', string> = {
  branch: 'branch_issue',
  loan: 'loan_out',
  assembly: 'assembly_out',
};

export async function receiveStockByBarcode(user: McUser | null, barcode: string) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const code = barcode.trim();
    if (!code) return { ok: false as const, error: 'กรุณาระบุบาร์โค้ดหรือรหัสอะไหล่' };

    const result = await withTransaction(async (client) => {
      const partRes = await client.query<SparePartDbRow>(
        `SELECT p.id, p.code, p.barcode, p.name, p.unit, p.cost_per_unit, p.reorder_point,
                p.stock_qty, m.name AS category_name, p.image_url, p.erp_material_code,
                p.supplier_name, p.storage_location, p.is_external_purchase, p.price_mode,
                p.vat_rate, p.cost_incl_vat
         FROM spare_parts p
         LEFT JOIN master_data m ON m.id = p.category_id
         WHERE (p.barcode = $1 OR p.code = $1) AND p.is_active
         LIMIT 1
         FOR UPDATE OF p`,
        [code]
      );
      if (partRes.rowCount === 0) throw new AppError('ไม่พบบาร์โค้ดหรือรหัสอะไหล่');
      const part = partRes.rows[0];
      const newQty = part.stock_qty + 1;
      const refDoc = await nextStockReceiveRef(client);
      await client.query(`UPDATE spare_parts SET stock_qty = $2, updated_at = now() WHERE id = $1`, [
        part.id,
        newQty,
      ]);
      const mvRes = await client.query<MovementDbRow>(
        `INSERT INTO stock_movements (
           part_id, part_name, movement_type, quantity_change, balance_after,
           ref_doc, actor_id, actor_name
         )
         VALUES ($1, $2, 'receive', 1, $3, $4, $5, $6)
         RETURNING id, occurred_at, part_name, movement_type::text AS movement_type,
                   quantity_change, balance_after, ref_doc, actor_name`,
        [part.id, part.name, newQty, refDoc, actorUser.id, actorUser.fullName]
      );
      await audit(client, actorUser, 'stock.receive', 'spare_part', part.code, {
        mode: 'single',
        qty: 1,
        refDoc,
        balanceAfter: newQty,
      });
      return {
        part: mapSparePartRow({ ...part, stock_qty: newQty }),
        movement: mapMovementRow(mvRes.rows[0]),
      };
    });

    return { ok: true as const, ...result };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกรับเข้าไม่สำเร็จ') };
  }
}

export async function receiveStockBatch(user: McUser | null, payload: { barcode: string; qty: number; refDoc?: string }) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const code = payload.barcode.trim();
    const qty = Math.floor(Number(payload.qty));
    if (!code) return { ok: false as const, error: 'กรุณาระบุบาร์โค้ดหรือรหัสอะไหล่' };
    if (!Number.isFinite(qty) || qty <= 0) return { ok: false as const, error: 'จำนวนต้องมากกว่า 0' };
    const refDoc = (payload.refDoc ?? '').trim() || null;

    const result = await withTransaction(async (client) => {
      const partRes = await client.query<SparePartDbRow>(
        `SELECT p.id, p.code, p.barcode, p.name, p.unit, p.cost_per_unit, p.reorder_point,
                p.stock_qty, m.name AS category_name, p.image_url, p.erp_material_code,
                p.supplier_name, p.storage_location, p.is_external_purchase, p.price_mode,
                p.vat_rate, p.cost_incl_vat
         FROM spare_parts p
         LEFT JOIN master_data m ON m.id = p.category_id
         WHERE (p.barcode = $1 OR p.code = $1) AND p.is_active
         LIMIT 1
         FOR UPDATE OF p`,
        [code]
      );
      if (partRes.rowCount === 0) throw new AppError('ไม่พบบาร์โค้ดหรือรหัสอะไหล่');
      const part = partRes.rows[0];
      const newQty = part.stock_qty + qty;
      const finalRefDoc = refDoc ?? (await nextStockReceiveRef(client));
      await client.query(`UPDATE spare_parts SET stock_qty = $2, updated_at = now() WHERE id = $1`, [
        part.id,
        newQty,
      ]);
      const mvRes = await client.query<MovementDbRow>(
        `INSERT INTO stock_movements (
           part_id, part_name, movement_type, quantity_change, balance_after,
           ref_doc, actor_id, actor_name
         )
         VALUES ($1, $2, 'receive', $3, $4, $5, $6, $7)
         RETURNING id, occurred_at, part_name, movement_type::text AS movement_type,
                   quantity_change, balance_after, ref_doc, actor_name`,
        [part.id, part.name, qty, newQty, finalRefDoc, actorUser.id, actorUser.fullName]
      );
      await audit(client, actorUser, 'stock.receive', 'spare_part', part.code, {
        mode: 'batch',
        qty,
        refDoc: finalRefDoc,
        balanceAfter: newQty,
      });
      return {
        part: mapSparePartRow({ ...part, stock_qty: newQty }),
        movement: mapMovementRow(mvRes.rows[0]),
      };
    });

    return { ok: true as const, ...result };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกรับเข้าเป็นชุดไม่สำเร็จ') };
  }
}

async function nextSparePartCode(client: PoolClient) {
  await client.query(`SELECT pg_advisory_xact_lock(hashtext('spare_part_code')::bigint)`);
  const res = await client.query<{ max_seq: number }>(
    `SELECT COALESCE(MAX(SUBSTRING(code FROM 4)::int), 0)::int AS max_seq
     FROM spare_parts
     WHERE code ~ '^SP-[0-9]+$'`
  );
  return `SP-${String(Number(res.rows[0]?.max_seq ?? 0) + 1).padStart(5, '0')}`;
}

export async function createSparePart(user: McUser | null, payload: {
  code?: string;
  barcode?: string;
  erpMaterialCode?: string;
  name: string;
  unit: string;
  costInput: number;
  priceMode: SparePartPriceMode;
  vatRate?: number | string | null;
  reorderPoint: number;
  stockQty: number;
  supplierName?: string;
  storageLocation?: string;
  isExternalPurchase?: boolean;
  categoryId?: string;
  image?: File | null;
}) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    let code = (payload.code ?? '').trim();
    const name = payload.name.trim();
    const unit = payload.unit.trim();
    const barcode = (payload.barcode ?? '').trim() || null;
    const erpMaterialCode = (payload.erpMaterialCode ?? '').trim() || null;
    const supplierName = (payload.supplierName ?? '').trim() || null;
    const storageLocation = (payload.storageLocation ?? '').trim() || DEFAULT_STORAGE_LOCATION;
    const isExternalPurchase = Boolean(payload.isExternalPurchase);
    const costInput = Number(payload.costInput);
    const reorderPoint = Math.floor(Number(payload.reorderPoint));
    const stockQty = Math.floor(Number(payload.stockQty));
    const priceMode = payload.priceMode;
    const imageFile = isFileEntry(payload.image) ? payload.image : null;

    if (!name || !unit) {
      return { ok: false as const, error: 'กรุณากรอกชื่ออะไหล่และหน่วยนับ' };
    }
    if (priceMode !== 'excl' && priceMode !== 'incl') {
      return { ok: false as const, error: 'รูปแบบราคาไม่ถูกต้อง' };
    }
    if (!Number.isFinite(costInput) || costInput < 0) {
      return { ok: false as const, error: 'ราคาต้นทุนต่อหน่วยไม่ถูกต้อง' };
    }
    let vatRate: number | null = null;
    if (
      payload.vatRate !== null &&
      payload.vatRate !== undefined &&
      String(payload.vatRate).trim() !== ''
    ) {
      vatRate = Number(payload.vatRate);
      if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 100) {
        return { ok: false as const, error: 'VAT ต้องอยู่ระหว่าง 0 ถึง 100' };
      }
    }
    if (!Number.isFinite(reorderPoint) || reorderPoint < 0) {
      return { ok: false as const, error: 'จุดสั่งซื้อไม่ถูกต้อง' };
    }
    if (!Number.isFinite(stockQty) || stockQty < 0) {
      return { ok: false as const, error: 'จำนวนคงเหลือไม่ถูกต้อง' };
    }

    const cost = calculatePartCost({ costInput, priceMode, vatRate });

    const result = await withTransaction(async (client) => {
      let categoryId: number | null = null;
      let categoryName = '';
      const categoryIdRaw = (payload.categoryId ?? '').trim();
      if (categoryIdRaw) {
        categoryId = Number(categoryIdRaw);
        if (!Number.isInteger(categoryId)) throw new AppError('หมวดอะไหล่ไม่ถูกต้อง');
        const catRes = await client.query<{ name: string }>(
          `SELECT name FROM master_data WHERE id = $1 AND group_code = 'part_category' AND is_active LIMIT 1`,
          [categoryId]
        );
        if (catRes.rowCount === 0) throw new AppError('ไม่พบหมวดอะไหล่ที่เลือก');
        categoryName = catRes.rows[0].name;
      }

      if (!code) code = await nextSparePartCode(client);

      const dupRes = await client.query<{ code: string; barcode: string | null }>(
        `SELECT code, barcode FROM spare_parts
         WHERE code = $1 OR ($2::text IS NOT NULL AND barcode = $2)
         LIMIT 1`,
        [code, barcode]
      );
      if ((dupRes.rowCount ?? 0) > 0) {
        const dup = dupRes.rows[0];
        throw new AppError(dup.code === code ? 'รหัสอะไหล่นี้มีอยู่แล้ว' : 'บาร์โค้ดนี้มีอยู่แล้ว');
      }

      const savedImage = imageFile ? await saveImageFile(imageFile, 'spare-parts') : null;

      const inserted = await client.query<{ id: number }>(
        `INSERT INTO spare_parts (
           code, barcode, name, unit, cost_per_unit, cost_incl_vat, price_mode, vat_rate,
           reorder_point, stock_qty, category_id, erp_material_code, supplier_name,
           storage_location, is_external_purchase, image_url
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         RETURNING id`,
        [
          code,
          barcode,
          name,
          unit,
          cost.costPerUnit,
          cost.costInclVat,
          priceMode,
          vatRate,
          reorderPoint,
          stockQty,
          categoryId,
          erpMaterialCode,
          supplierName,
          storageLocation,
          isExternalPurchase,
          savedImage?.filePath ?? null,
        ]
      );
      const partId = inserted.rows[0].id;

      let movement: StockMovement | null = null;
      if (stockQty > 0) {
        const mvRes = await client.query<MovementDbRow>(
          `INSERT INTO stock_movements (
             part_id, part_name, movement_type, quantity_change, balance_after,
             ref_doc, actor_id, actor_name, note
           )
           VALUES ($1, $2, 'receive', $3, $3, 'OPENING', $4, $5, 'ยอดยกเข้าครั้งแรก')
           RETURNING id, occurred_at, part_name, movement_type::text AS movement_type,
                     quantity_change, balance_after, ref_doc, actor_name`,
          [partId, name, stockQty, actorUser.id, actorUser.fullName]
        );
        movement = mapMovementRow(mvRes.rows[0]);
      }

      await audit(client, actorUser, 'spare_part.create', 'spare_part', code, {
        barcode,
        name,
        unit,
        costPerUnit: cost.costPerUnit,
        costInclVat: cost.costInclVat,
        priceMode,
        vatRate,
        stockQty,
        categoryId,
        erpMaterialCode,
        supplierName,
        storageLocation,
        isExternalPurchase,
        imageUrl: savedImage?.filePath ?? null,
      });

      return {
        item: mapSparePartRow({
          id: partId,
          code,
          barcode,
          name,
          unit,
          cost_per_unit: cost.costPerUnit,
          cost_incl_vat: cost.costInclVat,
          price_mode: priceMode,
          vat_rate: vatRate,
          reorder_point: reorderPoint,
          stock_qty: stockQty,
          category_name: categoryName,
          image_url: savedImage?.filePath ?? null,
          erp_material_code: erpMaterialCode,
          supplier_name: supplierName,
          storage_location: storageLocation,
          is_external_purchase: isExternalPurchase,
        }),
        movement,
      };
    });

    return { ok: true as const, ...result };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'เพิ่มสินค้าไม่สำเร็จ') };
  }
}

// ----------------------------------------------------------------------
// Settings: master data / assets / PM plans
// ----------------------------------------------------------------------


function parseItemsPayload(raw: string) {
  if (!raw) throw new AppError('กรุณาเพิ่มรายการอะไหล่');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AppError('รายการอะไหล่ไม่ถูกต้อง');
  }
  if (!Array.isArray(parsed)) throw new AppError('รายการอะไหล่ไม่ถูกต้อง');
  const items: { partId: number; qty: number }[] = [];
  for (const entry of parsed) {
    const partId = Number((entry as { partId?: unknown })?.partId);
    const qty = Math.floor(Number((entry as { qty?: unknown })?.qty));
    if (!Number.isInteger(partId) || partId <= 0) throw new AppError('รหัสอะไหล่ในรายการไม่ถูกต้อง');
    if (!Number.isFinite(qty) || qty <= 0) throw new AppError('จำนวนอะไหล่ต้องมากกว่า 0');
    items.push({ partId, qty });
  }
  if (items.length === 0) throw new AppError('กรุณาเพิ่มรายการอะไหล่');
  return items;
}

export async function createStockTransfer(user: McUser | null, formData: FormData) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const modeRaw = formString(formData, 'mode');
    if (!['branch', 'loan', 'assembly'].includes(modeRaw)) {
      return { ok: false as const, error: 'ประเภทยืม/เบิกไม่ถูกต้อง' };
    }
    const mode = modeRaw as 'branch' | 'loan' | 'assembly';

    const sourceBranchName = formString(formData, 'sourceBranchName');
    if (!isKnownBranch(sourceBranchName)) {
      return { ok: false as const, error: 'กรุณาเลือกสาขาต้นทาง' };
    }

    let destBranchName = 'งานประกอบภายใน';
    if (mode !== 'assembly') {
      destBranchName = formString(formData, 'destBranchName');
      if (!isKnownBranch(destBranchName)) {
        return {
          ok: false as const,
          error:
            mode === 'loan'
              ? 'กรุณาเลือกสถานที่/สาขาที่นำไปทดสอบ'
              : 'กรุณาเลือกสาขาปลายทาง',
        };
      }
    }

    const sourceAddress = formString(formData, 'sourceAddress') || null;
    const transferAt = parseLocalDateTime(formString(formData, 'transferAt'));
    const senderName = formString(formData, 'senderName') || null;
    const receiverName = formString(formData, 'receiverName') || null;
    const note = formString(formData, 'note') || null;

    const rawItems = parseItemsPayload(formString(formData, 'items'));
    const merged = new Map<number, number>();
    for (const item of rawItems) {
      merged.set(item.partId, (merged.get(item.partId) ?? 0) + item.qty);
    }

    const evidenceFiles = formFiles(formData, 'evidence');
    if (evidenceFiles.length === 0) {
      return { ok: false as const, error: 'กรุณาแนบรูปหลักฐานการส่งออกอย่างน้อย 1 รูป' };
    }
    for (const file of evidenceFiles) validateImageFile(file);

    const signatureFiles = {
      keyer: formFile(formData, 'signatureKeyer'),
      sender: formFile(formData, 'signatureSender'),
      receiver: formFile(formData, 'signatureReceiver'),
    };
    for (const sig of Object.values(signatureFiles)) {
      if (sig) validateImageFile(sig);
    }

    const result = await withTransaction(async (client) => {
      const partIds = [...merged.keys()];
      const partsRes = await client.query<{
        id: number;
        code: string;
        name: string;
        barcode: string | null;
        unit: string;
        cost_per_unit: string;
        stock_qty: number;
      }>(
        `SELECT id, code, name, barcode, unit, cost_per_unit, stock_qty
         FROM spare_parts
         WHERE id = ANY($1::bigint[]) AND is_active
         FOR UPDATE`,
        [partIds]
      );
      const partMap = new Map(partsRes.rows.map((p) => [Number(p.id), p]));
      if (partMap.size !== partIds.length) throw new AppError('ไม่พบอะไหล่บางรายการในสต๊อก');

      const lineItems = [];
      let totalQty = 0;
      let totalAmount = 0;
      for (const [partId, qty] of merged) {
        const part = partMap.get(partId);
        if (!part) throw new AppError('ไม่พบอะไหล่ในรายการ');
        if (part.stock_qty < qty) {
          throw new AppError(`สต๊อก ${part.code} ไม่เพียงพอ (คงเหลือ ${part.stock_qty})`);
        }
        const unitCost = Number(part.cost_per_unit);
        const amount = qty * unitCost;
        totalQty += qty;
        totalAmount += amount;
        lineItems.push({ part, qty, unitCost, amount });
      }

      const docNo = await nextTransferDocNo(client, 'BI');
      const docRes = await client.query<{ id: number }>(
        `INSERT INTO stock_transfer_docs (
           doc_no, mode, source_branch_id, source_branch_name, dest_branch_id, dest_branch_name,
           source_address, transfer_at, keyer_user_id, keyer_name, sender_name, receiver_name,
           note, status, total_qty, total_amount, created_by
         )
         VALUES ($1, $2::transfer_mode, NULL, $3, NULL, $4, $5, $6, $7, $8, $9, $10, $11, 'confirmed', $12, $13, $7)
         RETURNING id`,
        [
          docNo,
          mode,
          sourceBranchName,
          destBranchName,
          sourceAddress,
          transferAt,
          actorUser.id,
          actorUser.fullName,
          senderName,
          receiverName,
          note,
          totalQty,
          totalAmount,
        ]
      );
      const docId = docRes.rows[0].id;

      const sigKeyer = signatureFiles.keyer
        ? (await saveImageFile(signatureFiles.keyer, `transfers/${docNo}`)).filePath
        : null;
      const sigSender = signatureFiles.sender
        ? (await saveImageFile(signatureFiles.sender, `transfers/${docNo}`)).filePath
        : null;
      const sigReceiver = signatureFiles.receiver
        ? (await saveImageFile(signatureFiles.receiver, `transfers/${docNo}`)).filePath
        : null;
      if (sigKeyer || sigSender || sigReceiver) {
        await client.query(
          `UPDATE stock_transfer_docs
           SET signature_keyer_url = $2, signature_sender_url = $3, signature_receiver_url = $4
           WHERE id = $1`,
          [docId, sigKeyer, sigSender, sigReceiver]
        );
      }

      const movementType = TRANSFER_MOVEMENT_TYPE[mode];
      for (const line of lineItems) {
        await client.query(
          `INSERT INTO stock_transfer_items (
             doc_id, part_id, part_code, part_name, barcode, qty, unit, unit_cost, amount
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            docId,
            line.part.id,
            line.part.code,
            line.part.name,
            line.part.barcode,
            line.qty,
            line.part.unit,
            line.unitCost,
            line.amount,
          ]
        );

        const updRes = await client.query<{ stock_qty: number }>(
          `UPDATE spare_parts
           SET stock_qty = stock_qty - $2, updated_at = now()
           WHERE id = $1
           RETURNING stock_qty`,
          [line.part.id, line.qty]
        );
        const balanceAfter = updRes.rows[0]?.stock_qty ?? 0;
        if (balanceAfter < 0) throw new AppError(`สต๊อก ${line.part.code} ไม่เพียงพอ`);

        await client.query(
          `INSERT INTO stock_movements (
             part_id, part_name, movement_type, quantity_change, balance_after,
             ref_doc, actor_id, actor_name, note, occurred_at
           )
           VALUES ($1, $2, $3::stock_movement_type, $4, $5, $6, $7, $8, $9, $10)`,
          [
            line.part.id,
            line.part.name,
            movementType,
            -line.qty,
            balanceAfter,
            docNo,
            actorUser.id,
            actorUser.fullName,
            `${sourceBranchName} → ${destBranchName}`,
            transferAt,
          ]
        );
      }

      for (const file of evidenceFiles) {
        const saved = await saveImageFile(file, `transfers/${docNo}`);
        await client.query(
          `INSERT INTO stock_transfer_evidence (
             doc_id, file_path, file_name, mime_type, size_bytes, captured_at, uploaded_by
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            docId,
            saved.filePath,
            saved.fileName,
            saved.mimeType,
            saved.sizeBytes,
            saved.capturedAt,
            actorUser.id,
          ]
        );
      }

      await client.query(
        `INSERT INTO notifications (user_id, title, message, type, ref_type, ref_id)
         VALUES (NULL, 'เบิกจ่ายอะไหล่', $1, 'stock_transfer', 'stock_transfer', $2)`,
        [`${docNo} · ${sourceBranchName} → ${destBranchName} (${totalQty} หน่วย)`, docId]
      );

      await audit(client, actorUser, 'stock_transfer.create', 'stock_transfer', docNo, {
        mode,
        totalQty,
        totalAmount,
        itemCount: lineItems.length,
        evidenceCount: evidenceFiles.length,
      });

      return { docNo, totalQty, totalAmount };
    });

    return { ok: true as const, ...result };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'ยืนยันเบิกจ่ายไม่สำเร็จ') };
  }
}

export async function createStockReturn(user: McUser | null, formData: FormData) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const returnType = formString(formData, 'returnType');
    if (!['loan_return', 'assembly_receive', 'cancel'].includes(returnType)) {
      return { ok: false as const, error: 'ประเภทการคืนไม่ถูกต้อง' };
    }
    const refDocNo = formString(formData, 'refDocNo');
    if (!refDocNo) return { ok: false as const, error: 'กรุณาเลือกเลขที่เอกสารอ้างอิง' };

    const returnedAt = parseLocalDateTime(formString(formData, 'returnedAt'));
    const note = formString(formData, 'note') || null;
    const rawItems = parseItemsPayload(formString(formData, 'items'));
    const merged = new Map<number, number>();
    for (const item of rawItems) {
      merged.set(item.partId, (merged.get(item.partId) ?? 0) + item.qty);
    }

    const result = await withTransaction(async (client) => {
      const docRes = await client.query<{
        id: number;
        doc_no: string;
        mode: 'branch' | 'loan' | 'assembly';
        status: string;
      }>(
        `SELECT id, doc_no, mode::text AS mode, status::text AS status
         FROM stock_transfer_docs
         WHERE doc_no = $1
         FOR UPDATE`,
        [refDocNo]
      );
      if (docRes.rowCount === 0) throw new AppError('ไม่พบเอกสารอ้างอิง');
      const doc = docRes.rows[0];
      if (doc.status !== 'confirmed') throw new AppError('เอกสารนี้ไม่อยู่ในสถานะที่ยืนยันแล้ว');

      if (returnType === 'loan_return' && doc.mode !== 'loan') {
        throw new AppError('เอกสารนี้ไม่ใช่รายการยืมทดสอบ');
      }
      if (returnType === 'assembly_receive' && doc.mode !== 'assembly') {
        throw new AppError('เอกสารนี้ไม่ใช่รายการนำไปประกอบ');
      }

      const docItemsRes = await client.query<{
        part_id: number | null;
        part_code: string;
        part_name: string;
        qty: number;
        unit: string;
      }>(
        `SELECT part_id, part_code, part_name, qty, unit
         FROM stock_transfer_items
         WHERE doc_id = $1`,
        [doc.id]
      );
      const docItems = new Map<number, (typeof docItemsRes.rows)[number]>();
      for (const item of docItemsRes.rows) {
        if (item.part_id !== null) docItems.set(Number(item.part_id), item);
      }

      const returnedRes = await client.query<{ part_id: number; returned_qty: number }>(
        `SELECT ri.part_id, COALESCE(SUM(ri.qty), 0)::int AS returned_qty
         FROM stock_return_items ri
         JOIN stock_returns r ON r.id = ri.return_id
         WHERE r.ref_doc_id = $1 AND ri.part_id IS NOT NULL
         GROUP BY ri.part_id`,
        [doc.id]
      );
      const returnedMap = new Map(
        returnedRes.rows.map((r) => [Number(r.part_id), Number(r.returned_qty)])
      );

      const lines: {
        partId: number;
        partCode: string;
        partName: string;
        unit: string;
        qty: number;
      }[] = [];

      for (const [partId, qty] of merged) {
        const docItem = docItems.get(partId);
        if (!docItem) throw new AppError('มีรายการอะไหล่ที่ไม่อยู่ในเอกสารอ้างอิง');
        const alreadyReturned = returnedMap.get(partId) ?? 0;
        const remaining = docItem.qty - alreadyReturned;
        if (qty > remaining) {
          throw new AppError(`จำนวนคืนของ ${docItem.part_code} เกินยอดคงค้าง (เหลือ ${remaining})`);
        }
        lines.push({
          partId,
          partCode: docItem.part_code,
          partName: docItem.part_name,
          unit: docItem.unit,
          qty,
        });
      }

      const prefix = returnType === 'cancel' ? 'CN' : 'RT';
      const returnDocNo = await nextReturnDocNo(client, prefix);
      const returnRes = await client.query<{ id: number }>(
        `INSERT INTO stock_returns (
           doc_no, ref_doc_id, ref_doc_no, return_type, returned_at, created_by, note
         )
         VALUES ($1, $2, $3, $4::return_type, $5, $6, $7)
         RETURNING id`,
        [returnDocNo, doc.id, doc.doc_no, returnType, returnedAt, actorUser.id, note]
      );
      const returnId = returnRes.rows[0].id;

      const movementType = returnType === 'cancel' ? 'cancel_in' : 'return_in';
      let totalQty = 0;

      for (const line of lines) {
        await client.query(
          `INSERT INTO stock_return_items (
             return_id, part_id, part_code, part_name, qty, unit, note
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            returnId,
            line.partId,
            line.partCode,
            line.partName,
            line.qty,
            line.unit,
            returnType === 'cancel' ? 'ยกเลิกใบเบิก' : null,
          ]
        );

        const updRes = await client.query<{ stock_qty: number }>(
          `UPDATE spare_parts
           SET stock_qty = stock_qty + $2, updated_at = now()
           WHERE id = $1
           RETURNING stock_qty`,
          [line.partId, line.qty]
        );
        if (updRes.rowCount === 0) throw new AppError(`ไม่พบอะไหล่ ${line.partCode} ในคลัง`);
        const balanceAfter = updRes.rows[0].stock_qty;
        totalQty += line.qty;

        await client.query(
          `INSERT INTO stock_movements (
             part_id, part_name, movement_type, quantity_change, balance_after,
             ref_doc, actor_id, actor_name, note, occurred_at
           )
           VALUES ($1, $2, $3::stock_movement_type, $4, $5, $6, $7, $8, $9, $10)`,
          [
            line.partId,
            line.partName,
            movementType,
            line.qty,
            balanceAfter,
            returnDocNo,
            actorUser.id,
            actorUser.fullName,
            `อ้างอิง ${doc.doc_no}`,
            returnedAt,
          ]
        );
      }

      if (returnType === 'cancel') {
        await client.query(
          `UPDATE stock_transfer_docs SET status = 'cancelled', updated_at = now() WHERE id = $1`,
          [doc.id]
        );
      }

      await client.query(
        `INSERT INTO notifications (user_id, title, message, type, ref_type, ref_id)
         VALUES (NULL, 'บันทึกการคืน/รับกลับอะไหล่', $1, 'stock_return', 'stock_transfer', $2)`,
        [`${returnDocNo} · อ้างอิง ${doc.doc_no} (${totalQty} หน่วย)`, doc.id]
      );

      await audit(client, actorUser, 'stock_return.create', 'stock_return', returnDocNo, {
        returnType,
        refDocNo: doc.doc_no,
        totalQty,
      });

      return { docNo: returnDocNo, refDocNo: doc.doc_no, totalQty };
    });

    return { ok: true as const, ...result };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกการคืนไม่สำเร็จ') };
  }
}


// ----------------------------------------------------------------------
// Inventory constants and row mappers (moved from actions.ts)
// ----------------------------------------------------------------------

const MOVEMENT_TYPE_TO_THAI: Record<string, StockMovement['type']> = {
  receive: 'รับเข้า',
  issue: 'เบิกใช้',
  branch_issue: 'จ่ายสาขา',
  loan_out: 'ยืมทดสอบ',
  assembly_out: 'นำไปประกอบ',
  return_in: 'คืนคลัง',
  cancel_in: 'ยกเลิกใบเบิก',
  adjust: 'ปรับยอด',
};

type SparePartDbRow = {
  id: number;
  code: string;
  barcode: string | null;
  name: string;
  unit: string;
  cost_per_unit: string | number;
  reorder_point: number;
  stock_qty: number;
  category_name?: string | null;
  image_url?: string | null;
  erp_material_code?: string | null;
  supplier_name?: string | null;
  storage_location?: string | null;
  is_external_purchase?: boolean | null;
  price_mode?: string | null;
  vat_rate?: string | number | null;
  cost_incl_vat?: string | number | null;
};

function mapSparePartRow(row: SparePartDbRow): SparePartItem {
  return {
    id: String(row.id),
    code: row.code,
    barcode: row.barcode ?? '',
    name: row.name,
    unit: row.unit,
    costPerUnit: Number(row.cost_per_unit),
    reorderPoint: row.reorder_point,
    stockQty: row.stock_qty,
    category: row.category_name ?? '',
    imageUrl: row.image_url ?? '',
    erpMaterialCode: row.erp_material_code ?? '',
    supplierName: row.supplier_name ?? '',
    storageLocation: row.storage_location ?? DEFAULT_STORAGE_LOCATION,
    isExternalPurchase: Boolean(row.is_external_purchase),
    priceMode: row.price_mode === 'incl' ? 'incl' : 'excl',
    vatRate: row.vat_rate === null || row.vat_rate === undefined ? null : Number(row.vat_rate),
    costInclVat: Number(row.cost_incl_vat ?? row.cost_per_unit ?? 0),
  };
}

type MovementDbRow = {
  id: number;
  occurred_at: Date | string;
  part_name: string;
  movement_type: string;
  quantity_change: number;
  balance_after: number;
  ref_doc: string | null;
  actor_name: string;
};

function mapMovementRow(row: MovementDbRow): StockMovement {
  return {
    id: String(row.id),
    timestamp: formatBuddhistMinutes(row.occurred_at) ?? '',
    partName: row.part_name,
    type: MOVEMENT_TYPE_TO_THAI[row.movement_type] ?? 'ปรับยอด',
    change: row.quantity_change,
    balance: row.balance_after,
    refDoc: row.ref_doc ?? '-',
    actor: row.actor_name,
  };
}

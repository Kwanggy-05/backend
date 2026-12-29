// Sending parts to a branch, lending them, using them for assembly, and getting them back.
import type { McUser } from '../../types';
import type { BranchIssueInitialData, BranchTransferDetailView } from './types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole, BRANCH_ISSUE_STAFF } from '../../shared/auth-guard';
import { nextReturnDocNo, nextTransferDocNo } from '../../shared/doc-number';
import { AppError } from '../../shared/errors';
import { bangkokToday, parseLocalDateTime } from '../../shared/format';
import { positiveInteger, textOrNull } from '../../shared/input';
import { saveImageFile, validateImageFile } from '../../shared/uploads';
import { insertNotification } from '../notifications/repository';
import { ALL_BRANCHES, isKnownBranch } from './branches';
import { toTransfer, toTransferDetail } from './mapper';
import { lockParts, moveStock, type MovementType } from './parts.repository';
import { getSpareParts } from './parts.service';
import { getStockReport } from './report.service';
import * as repo from './transfer.repository';

export async function getBranchIssueInitialData(): Promise<BranchIssueInitialData> {
  const today = bangkokToday();
  const month = today.slice(0, 7);
  const [parts, docs, items, returnedRows, initialReport] = await Promise.all([
    getSpareParts(),
    repo.listRecentTransfers(pool),
    repo.listTransferItems(pool),
    repo.listReturnedQuantities(pool),
    getStockReport({ tab: 'stock', period: 'monthly', month }),
  ]);
  const itemsByDoc = Map.groupBy(items, (item) => item.doc_id);
  const returnedByDoc = new Map<string, Map<number, number>>();
  for (const row of returnedRows) {
    let byPart = returnedByDoc.get(row.ref_doc_id);
    if (!byPart) {
      byPart = new Map();
      returnedByDoc.set(row.ref_doc_id, byPart);
    }
    byPart.set(Number(row.part_id), row.qty);
  }

  return {
    branches: ALL_BRANCHES.map((name, index) => ({ id: String(index + 1), code: '', name })),
    parts,
    docs: docs.map((doc) =>
      toTransfer(doc, itemsByDoc.get(doc.id) ?? [], returnedByDoc.get(doc.id))
    ),
    initialReport,
    today,
    month,
  };
}

export async function getStockTransferDetail(
  docNo: string
): Promise<BranchTransferDetailView | null> {
  const doc = await repo.findTransferByDocNo(pool, docNo);
  if (!doc) return null;
  const [items, evidence, returned] = await Promise.all([
    repo.listItemsOf(pool, doc.id),
    repo.listEvidenceOf(pool, doc.id),
    repo.returnedQuantities(pool, doc.id),
  ]);
  return toTransferDetail(doc, items, evidence, returned);
}

/** Reads the chosen parts as { part id -> quantity }; a part listed twice is added up. */
function parseItems(json: string) {
  if (!json) throw new AppError('กรุณาเพิ่มรายการอะไหล่');
  let list: unknown;
  try {
    list = JSON.parse(json);
  } catch {
    list = null;
  }
  if (!Array.isArray(list)) throw new AppError('รายการอะไหล่ไม่ถูกต้อง');
  if (list.length === 0) throw new AppError('กรุณาเพิ่มรายการอะไหล่');

  const quantities = new Map<number, number>();
  for (const entry of list as ({ partId?: unknown; qty?: unknown } | null)[]) {
    const partId = Number(entry?.partId);
    if (!Number.isInteger(partId) || partId <= 0) throw new AppError('รหัสอะไหล่ในรายการไม่ถูกต้อง');
    const qty = positiveInteger(entry?.qty, 'จำนวนอะไหล่ต้องมากกว่า 0');
    quantities.set(partId, (quantities.get(partId) ?? 0) + qty);
  }
  return quantities;
}

// ---------------------------------------------------------------- sending out

const OUT_MOVEMENT: Record<repo.TransferMode, MovementType> = {
  branch: 'branch_issue',
  loan: 'loan_out',
  assembly: 'assembly_out',
};

export type TransferInput = {
  mode: string;
  sourceBranchName: string;
  destBranchName: string;
  sourceAddress: string;
  transferAt: string;
  senderName: string;
  receiverName: string;
  note: string;
  /** JSON list of { partId, qty }. */
  items: string;
  evidence: File[];
  signatures: { keyer: File | null; sender: File | null; receiver: File | null };
};

function parseMode(value: string): repo.TransferMode {
  if (!Object.hasOwn(OUT_MOVEMENT, value)) throw new AppError('ประเภทยืม/เบิกไม่ถูกต้อง');
  return value as repo.TransferMode;
}

function parseDestination(mode: repo.TransferMode, name: string) {
  if (mode === 'assembly') return 'งานประกอบภายใน';
  if (!isKnownBranch(name)) {
    throw new AppError(
      mode === 'loan' ? 'กรุณาเลือกสถานที่/สาขาที่นำไปทดสอบ' : 'กรุณาเลือกสาขาปลายทาง'
    );
  }
  return name;
}

export async function createStockTransfer(user: McUser | null, input: TransferInput) {
  const actor = requireRole(user, BRANCH_ISSUE_STAFF);

  const mode = parseMode(input.mode);
  const { sourceBranchName, evidence, signatures } = input;
  if (!isKnownBranch(sourceBranchName)) throw new AppError('กรุณาเลือกสาขาต้นทาง');
  const destBranchName = parseDestination(mode, input.destBranchName);
  const transferAt = parseLocalDateTime(input.transferAt);
  const quantities = parseItems(input.items);
  if (evidence.length === 0) throw new AppError('กรุณาแนบรูปหลักฐานการส่งออกอย่างน้อย 1 รูป');
  if (evidence.length > 4) throw new AppError('แนบรูปหลักฐานได้สูงสุด 4 รูป');
  await Promise.all(evidence.map(validateImageFile));
  for (const file of Object.values(signatures)) if (file) await validateImageFile(file);

  return withTransaction(async (client) => {
    const parts = new Map(
      (await lockParts(client, [...quantities.keys()])).map((part) => [Number(part.id), part])
    );
    if (parts.size !== quantities.size) throw new AppError('ไม่พบอะไหล่บางรายการในสต๊อก');

    const lines = [...quantities].map(([partId, qty]) => {
      const part = parts.get(partId)!;
      if (part.stock_qty < qty) {
        throw new AppError(`สต๊อก ${part.code} ไม่เพียงพอ (คงเหลือ ${part.stock_qty})`);
      }
      const unitCost = Number(part.cost_per_unit);
      return { part, qty, unitCost, amount: qty * unitCost };
    });
    const totalQty = lines.reduce((sum, line) => sum + line.qty, 0);
    const totalAmount = lines.reduce((sum, line) => sum + line.amount, 0);

    const docNo = await nextTransferDocNo(client, 'BI');
    const save = async (file: File | null) =>
      file ? (await saveImageFile(file, `transfers/${docNo}`)).filePath : null;
    const docId = await repo.insertTransfer(client, {
      docNo,
      mode,
      sourceBranchName,
      destBranchName,
      sourceAddress: textOrNull(input.sourceAddress),
      transferAt,
      keyer: actor,
      senderName: textOrNull(input.senderName),
      receiverName: textOrNull(input.receiverName),
      note: textOrNull(input.note),
      totalQty,
      totalAmount,
      signatures: {
        keyer: await save(signatures.keyer),
        sender: await save(signatures.sender),
        receiver: await save(signatures.receiver),
      },
    });

    const route = `${sourceBranchName} → ${destBranchName}`;
    for (const line of lines) {
      await repo.insertTransferItem(client, docId, line);
      await moveStock(client, {
        partId: line.part.id,
        partName: line.part.name,
        type: OUT_MOVEMENT[mode],
        change: -line.qty,
        refDoc: docNo,
        by: actor,
        note: route,
        occurredAt: transferAt,
      });
    }
    for (const file of evidence) {
      const image = await saveImageFile(file, `transfers/${docNo}`);
      await repo.insertEvidence(client, docId, image, actor.id);
    }

    await insertNotification(client, {
      userId: null,
      title: 'เบิกจ่ายอะไหล่',
      message: `${docNo} · ${route} (${totalQty} หน่วย)`,
      type: 'stock_transfer',
      refType: 'stock_transfer',
      refId: docId,
    });
    await audit(client, actor, 'stock_transfer.create', 'stock_transfer', docNo, {
      mode,
      totalQty,
      totalAmount,
      itemCount: lines.length,
      evidenceCount: evidence.length,
    });
    return { docNo, totalQty, totalAmount };
  });
}

// ---------------------------------------------------------------- getting back

export type ReturnInput = {
  returnType: string;
  refDocNo: string;
  returnedAt: string;
  note: string;
  /** JSON list of { partId, qty }. */
  items: string;
};

const RETURN_TYPES: repo.ReturnType[] = ['loan_return', 'assembly_receive', 'cancel'];

function parseReturnType(value: string): repo.ReturnType {
  const type = RETURN_TYPES.find((known) => known === value);
  if (!type) throw new AppError('ประเภทการคืนไม่ถูกต้อง');
  return type;
}

export async function createStockReturn(user: McUser | null, input: ReturnInput) {
  const actor = requireRole(user, BRANCH_ISSUE_STAFF);

  const returnType = parseReturnType(input.returnType);
  if (!input.refDocNo) throw new AppError('กรุณาเลือกเลขที่เอกสารอ้างอิง');
  const returnedAt = parseLocalDateTime(input.returnedAt);
  const quantities = parseItems(input.items);
  const cancelling = returnType === 'cancel';

  return withTransaction(async (client) => {
    const transfer = await repo.lockTransfer(client, input.refDocNo);
    if (!transfer) throw new AppError('ไม่พบเอกสารอ้างอิง');
    if (transfer.status !== 'confirmed') throw new AppError('เอกสารนี้ไม่อยู่ในสถานะที่ยืนยันแล้ว');
    if (returnType === 'loan_return' && transfer.mode !== 'loan') {
      throw new AppError('เอกสารนี้ไม่ใช่รายการยืมทดสอบ');
    }
    if (returnType === 'assembly_receive' && transfer.mode !== 'assembly') {
      throw new AppError('เอกสารนี้ไม่ใช่รายการนำไปประกอบ');
    }

    const sent = new Map(
      (await repo.listItemsOf(client, transfer.id)).map((item) => [Number(item.part_id), item])
    );
    const returned = await repo.returnedQuantities(client, transfer.id);
    const lines = [...quantities].map(([partId, qty]) => {
      const item = sent.get(partId);
      if (!item) throw new AppError('มีรายการอะไหล่ที่ไม่อยู่ในเอกสารอ้างอิง');
      const remaining = item.qty - (returned.get(partId) ?? 0);
      if (qty > remaining) {
        throw new AppError(`จำนวนคืนของ ${item.part_code} เกินยอดคงค้าง (เหลือ ${remaining})`);
      }
      return { partId, partCode: item.part_code, partName: item.part_name, unit: item.unit, qty };
    });
    const totalQty = lines.reduce((sum, line) => sum + line.qty, 0);

    const docNo = await nextReturnDocNo(client, cancelling ? 'CN' : 'RT');
    const returnId = await repo.insertReturn(client, {
      docNo,
      transfer,
      type: returnType,
      returnedAt,
      by: actor,
      note: textOrNull(input.note),
    });
    for (const line of lines) {
      await repo.insertReturnItem(client, returnId, {
        ...line,
        note: cancelling ? 'ยกเลิกใบเบิก' : null,
      });
      const movement = await moveStock(client, {
        partId: line.partId,
        partName: line.partName,
        type: cancelling ? 'cancel_in' : 'return_in',
        change: line.qty,
        refDoc: docNo,
        by: actor,
        note: `อ้างอิง ${transfer.doc_no}`,
        occurredAt: returnedAt,
      });
      if (!movement) throw new AppError(`ไม่พบอะไหล่ ${line.partCode} ในคลัง`);
    }
    // A document that still has parts out stays open, so that the rest can come back later.
    const allBack = [...sent].every(
      ([partId, item]) =>
        item.part_id === null ||
        (returned.get(partId) ?? 0) + (quantities.get(partId) ?? 0) >= item.qty
    );
    if (cancelling && allBack) await repo.setTransferCancelled(client, transfer.id);

    await insertNotification(client, {
      userId: null,
      title: 'บันทึกการคืน/รับกลับอะไหล่',
      message: `${docNo} · อ้างอิง ${transfer.doc_no} (${totalQty} หน่วย)`,
      type: 'stock_return',
      refType: 'stock_transfer',
      refId: transfer.id,
    });
    await audit(client, actor, 'stock_return.create', 'stock_return', docNo, {
      returnType,
      refDocNo: transfer.doc_no,
      totalQty,
    });
    return { docNo, refDocNo: transfer.doc_no, totalQty };
  });
}

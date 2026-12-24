// SQL about the documents for parts sent out and given back.
import type { McUser } from '../../types';
import type { Queryable } from '../../db/client';
import type { SavedImage } from '../../shared/uploads';

export type TransferMode = 'branch' | 'loan' | 'assembly';
export type ReturnType = 'loan_return' | 'assembly_receive' | 'cancel';

export type TransferRow = {
  id: string;
  doc_no: string;
  mode: TransferMode;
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
};

export type TransferItemRow = {
  id: string;
  doc_id: string;
  part_id: string | null;
  part_code: string;
  part_name: string;
  barcode: string | null;
  qty: number;
  unit: string;
  unit_cost: string;
  amount: string;
};

export type TransferDetailRow = TransferRow & {
  signature_keyer_url: string | null;
  signature_sender_url: string | null;
  signature_receiver_url: string | null;
};

export type EvidenceRow = {
  id: string;
  file_path: string;
  file_name: string | null;
};

const ITEM_COLUMNS =
  'id, doc_id, part_id, part_code, part_name, barcode, qty, unit, unit_cost, amount';

export async function listRecentTransfers(db: Queryable) {
  const res = await db.query<TransferRow>(
    `SELECT id, doc_no, mode::text AS mode, source_branch_name, dest_branch_name,
            source_address, transfer_at, keyer_name, sender_name, receiver_name,
            note, status::text AS status, total_qty, total_amount
     FROM stock_transfer_docs
     ORDER BY created_at DESC
     LIMIT 50`
  );
  return res.rows;
}

export async function listTransferItems(db: Queryable) {
  const res = await db.query<TransferItemRow>(
    `SELECT ${ITEM_COLUMNS} FROM stock_transfer_items ORDER BY id`
  );
  return res.rows;
}

export async function findTransferByDocNo(db: Queryable, docNo: string) {
  const res = await db.query<TransferDetailRow>(
    `SELECT id, doc_no, mode::text AS mode, source_branch_name, dest_branch_name,
            source_address, transfer_at, keyer_name, sender_name, receiver_name,
            note, status::text AS status, total_qty, total_amount,
            signature_keyer_url, signature_sender_url, signature_receiver_url
     FROM stock_transfer_docs
     WHERE doc_no = $1`,
    [docNo]
  );
  return res.rows[0] ?? null;
}

export async function listEvidenceOf(db: Queryable, docId: string) {
  const res = await db.query<EvidenceRow>(
    `SELECT id, file_path, file_name FROM stock_transfer_evidence WHERE doc_id = $1 ORDER BY id`,
    [docId]
  );
  return res.rows;
}

export async function insertTransfer(
  db: Queryable,
  t: {
    docNo: string;
    mode: TransferMode;
    sourceBranchName: string;
    destBranchName: string;
    sourceAddress: string | null;
    transferAt: Date;
    keyer: McUser;
    senderName: string | null;
    receiverName: string | null;
    note: string | null;
    totalQty: number;
    totalAmount: number;
    signatures: { keyer: string | null; sender: string | null; receiver: string | null };
  }
) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO stock_transfer_docs (
       doc_no, mode, source_branch_name, dest_branch_name, source_address, transfer_at,
       keyer_user_id, keyer_name, sender_name, receiver_name, note, status,
       total_qty, total_amount, created_by,
       signature_keyer_url, signature_sender_url, signature_receiver_url
     )
     VALUES ($1, $2::transfer_mode, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'confirmed',
             $12, $13, $7, $14, $15, $16)
     RETURNING id`,
    [
      t.docNo,
      t.mode,
      t.sourceBranchName,
      t.destBranchName,
      t.sourceAddress,
      t.transferAt,
      t.keyer.id,
      t.keyer.fullName,
      t.senderName,
      t.receiverName,
      t.note,
      t.totalQty,
      t.totalAmount,
      t.signatures.keyer,
      t.signatures.sender,
      t.signatures.receiver,
    ]
  );
  return res.rows[0]!.id;
}

export async function insertTransferItem(
  db: Queryable,
  docId: string,
  item: {
    part: { id: string; code: string; name: string; barcode: string | null; unit: string };
    qty: number;
    unitCost: number;
    amount: number;
  }
) {
  const { part } = item;
  await db.query(
    `INSERT INTO stock_transfer_items (
       doc_id, part_id, part_code, part_name, barcode, qty, unit, unit_cost, amount
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [docId, part.id, part.code, part.name, part.barcode, item.qty, part.unit, item.unitCost, item.amount]
  );
}

export async function insertEvidence(db: Queryable, docId: string, image: SavedImage, uploadedBy: number) {
  await db.query(
    `INSERT INTO stock_transfer_evidence (
       doc_id, file_path, file_name, mime_type, size_bytes, captured_at, uploaded_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [docId, image.filePath, image.fileName, image.mimeType, image.sizeBytes, image.capturedAt, uploadedBy]
  );
}

/** Finds a document and holds it until the transaction ends. */
export async function lockTransfer(db: Queryable, docNo: string) {
  const res = await db.query<Pick<TransferRow, 'id' | 'doc_no' | 'mode' | 'status'>>(
    `SELECT id, doc_no, mode::text AS mode, status::text AS status
     FROM stock_transfer_docs
     WHERE doc_no = $1
     FOR UPDATE`,
    [docNo]
  );
  return res.rows[0] ?? null;
}

export async function listItemsOf(db: Queryable, docId: string) {
  const res = await db.query<TransferItemRow>(
    `SELECT ${ITEM_COLUMNS} FROM stock_transfer_items WHERE doc_id = $1`,
    [docId]
  );
  return res.rows;
}

/** How much of each part has already come back, for every document at once. */
export async function listReturnedQuantities(db: Queryable) {
  const res = await db.query<{ ref_doc_id: string; part_id: string; qty: number }>(
    `SELECT r.ref_doc_id, ri.part_id, SUM(ri.qty)::int AS qty
     FROM stock_return_items ri
     JOIN stock_returns r ON r.id = ri.return_id
     WHERE ri.part_id IS NOT NULL
     GROUP BY r.ref_doc_id, ri.part_id`
  );
  return res.rows;
}

/** How much of each part has already come back for a document. */
export async function returnedQuantities(db: Queryable, docId: string) {
  const res = await db.query<{ part_id: string; qty: number }>(
    `SELECT ri.part_id, SUM(ri.qty)::int AS qty
     FROM stock_return_items ri
     JOIN stock_returns r ON r.id = ri.return_id
     WHERE r.ref_doc_id = $1 AND ri.part_id IS NOT NULL
     GROUP BY ri.part_id`,
    [docId]
  );
  return new Map(res.rows.map((row) => [Number(row.part_id), row.qty]));
}

export async function insertReturn(
  db: Queryable,
  r: {
    docNo: string;
    transfer: { id: string; doc_no: string };
    type: ReturnType;
    returnedAt: Date;
    by: McUser;
    note: string | null;
  }
) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO stock_returns (
       doc_no, ref_doc_id, ref_doc_no, return_type, returned_at, created_by, note
     )
     VALUES ($1, $2, $3, $4::return_type, $5, $6, $7)
     RETURNING id`,
    [r.docNo, r.transfer.id, r.transfer.doc_no, r.type, r.returnedAt, r.by.id, r.note]
  );
  return res.rows[0]!.id;
}

export async function insertReturnItem(
  db: Queryable,
  returnId: string,
  item: { partId: number; partCode: string; partName: string; qty: number; unit: string; note: string | null }
) {
  await db.query(
    `INSERT INTO stock_return_items (return_id, part_id, part_code, part_name, qty, unit, note)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [returnId, item.partId, item.partCode, item.partName, item.qty, item.unit, item.note]
  );
}

export async function setTransferCancelled(db: Queryable, docId: string) {
  await db.query(
    `UPDATE stock_transfer_docs SET status = 'cancelled', updated_at = now() WHERE id = $1`,
    [docId]
  );
}

import type { MovementRow, MovementType, PartRow } from './parts.repository';
import type { MovementReportRow, StockRow } from './report.repository';
import type {
  EvidenceRow,
  TransferDetailRow,
  TransferItemRow,
  TransferRow,
} from './transfer.repository';
import type {
  BranchTransferDocView,
  BranchTransferItemView,
  BranchTransferDetailView,
  SparePartItem,
  StockMovement,
  StockReportRow,
} from './types';

import { formatBuddhistFull, formatBuddhistMinutes } from '../../shared/format';
import { DEFAULT_STORAGE_LOCATION } from './pricing';

const MOVEMENT_TO_THAI: Record<MovementType, StockMovement['type']> = {
  receive: 'รับเข้า',
  issue: 'เบิกใช้',
  branch_issue: 'จ่ายสาขา',
  loan_out: 'ยืมทดสอบ',
  assembly_out: 'นำไปประกอบ',
  return_in: 'คืนคลัง',
  cancel_in: 'ยกเลิกใบเบิก',
  adjust: 'ปรับยอด',
};

export function toPart(row: PartRow): SparePartItem {
  return {
    id: row.id,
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
    isExternalPurchase: row.is_external_purchase,
    priceMode: row.price_mode === 'incl' ? 'incl' : 'excl',
    vatRate: row.vat_rate === null ? null : Number(row.vat_rate),
    costInclVat: Number(row.cost_incl_vat),
  };
}

export function toMovement(row: MovementRow): StockMovement {
  return {
    id: row.id,
    timestamp: formatBuddhistMinutes(row.occurred_at) ?? '',
    partName: row.part_name,
    type: MOVEMENT_TO_THAI[row.movement_type],
    change: row.quantity_change,
    balance: row.balance_after,
    refDoc: row.ref_doc ?? '-',
    actor: row.actor_name,
  };
}

function toTransferItem(
  row: TransferItemRow,
  returnedByPart?: Map<number, number>
): BranchTransferItemView {
  return {
    id: row.id,
    partId: row.part_id ?? '',
    partCode: row.part_code,
    partName: row.part_name,
    barcode: row.barcode ?? '',
    qty: row.qty,
    returnedQty: returnedByPart?.get(Number(row.part_id)) ?? 0,
    unit: row.unit,
    unitCost: Number(row.unit_cost),
    amount: Number(row.amount),
  };
}

export function toTransfer(
  row: TransferRow,
  items: TransferItemRow[],
  returnedByPart?: Map<number, number>
): BranchTransferDocView {
  return {
    id: row.id,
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
    items: items.map((item) => toTransferItem(item, returnedByPart)),
  };
}

export function toTransferDetail(
  row: TransferDetailRow,
  items: TransferItemRow[],
  evidence: EvidenceRow[],
  returnedByPart?: Map<number, number>
): BranchTransferDetailView {
  return {
    ...toTransfer(row, items, returnedByPart),
    evidence: evidence.map((file) => ({
      id: file.id,
      url: file.file_path,
      fileName: file.file_name ?? '',
    })),
    signatures: {
      keyerUrl: row.signature_keyer_url,
      senderUrl: row.signature_sender_url,
      receiverUrl: row.signature_receiver_url,
    },
  };
}

export function toStockReportRow(row: StockRow): StockReportRow {
  return {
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
  };
}

export function toMovementReportRow(row: MovementReportRow, qty: number): StockReportRow {
  return {
    key: `mv-${row.id}`,
    date: formatBuddhistMinutes(row.occurred_at) ?? '',
    code: row.part_code ?? '-',
    name: row.part_name,
    unit: row.unit ?? '-',
    movementType: MOVEMENT_TO_THAI[row.movement_type],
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
}

import type { RequestRow, RequestStatus } from './repository';
import type { MaterialRequestItem } from './types';

import { formatBuddhistMinutes } from '../../shared/format';

export const STATUS_IN_THAI = {
  pending: 'รออนุมัติ',
  approved: 'อนุมัติแล้ว',
  erp_issued: 'เบิก ERP แล้ว',
  rejected: 'ปฏิเสธ',
} as const satisfies Record<RequestStatus, MaterialRequestItem['status']>;

export function toRequest(row: RequestRow): MaterialRequestItem {
  return {
    id: row.request_no,
    jobId: row.ticket_no,
    partCode: row.part_code,
    partName: row.part_name,
    qty: row.qty,
    unit: row.unit,
    requester: row.requester_name,
    status: STATUS_IN_THAI[row.status],
    erpDocNo: row.erp_doc_no ?? '-',
    createdAt: formatBuddhistMinutes(row.created_at) ?? '',
    note: row.note ?? '-',
    amount: row.qty * Number(row.cost_per_unit ?? 0),
  };
}

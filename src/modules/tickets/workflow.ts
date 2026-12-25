// The rules of a repair job: which status may follow which.
import type { TicketStatus } from './types';

import { AppError } from '../../shared/errors';

const STATUS_LABELS: Record<TicketStatus, string> = {
  waiting: 'รอช่างรับ',
  accepted: 'รับงาน',
  repairing: 'กำลังซ่อม',
  waiting_parts: 'รออะไหล่',
  waiting_vendor: 'รอผู้รับเหมา',
  done: 'ซ่อมเสร็จ',
  need_replace: 'ต้องเปลี่ยนใหม่',
  waiting_inspect: 'รอตรวจรับ',
  pending_cancel: 'รออนุมัติยกเลิก',
  closed: 'ปิดงาน',
  cancelled: 'ยกเลิกงาน',
};

// Handing over for inspection, closing and cancelling have their own actions,
// so they are not reachable by simply setting the status.
const NEXT_STATUSES: Record<TicketStatus, TicketStatus[]> = {
  waiting: [],
  accepted: ['repairing'],
  repairing: ['waiting_parts', 'waiting_vendor', 'done', 'need_replace'],
  waiting_parts: ['repairing'],
  waiting_vendor: ['repairing'],
  done: ['repairing', 'need_replace'],
  need_replace: ['repairing', 'done'],
  waiting_inspect: ['repairing'],
  pending_cancel: [],
  closed: [],
  cancelled: [],
};

export function parseStatus(value: string): TicketStatus {
  if (!Object.hasOwn(STATUS_LABELS, value)) throw new AppError('สถานะไม่ถูกต้อง');
  return value as TicketStatus;
}

export const statusLabel = (status: TicketStatus) => STATUS_LABELS[status];

export function assertCanMove(from: TicketStatus, to: TicketStatus) {
  if (!NEXT_STATUSES[from].includes(to)) {
    throw new AppError(
      `ไม่สามารถเปลี่ยนสถานะจาก "${STATUS_LABELS[from]}" เป็น "${STATUS_LABELS[to]}" ได้ตามขั้นตอนงาน`
    );
  }
}

export function assertOpen(status: TicketStatus) {
  if (status === 'closed' || status === 'cancelled') throw new AppError('ใบงานนี้ปิดหรือยกเลิกแล้ว');
}

/** While a cancel request waits for a supervisor, the ticket is on hold. */
export function assertNotOnHold(status: TicketStatus) {
  if (status === 'pending_cancel') {
    throw new AppError('ใบงานนี้อยู่ระหว่างรออนุมัติยกเลิก ไม่สามารถดำเนินการได้');
  }
}

/** Open and not on hold: work on the ticket may go on. */
export function assertWorkable(status: TicketStatus) {
  assertOpen(status);
  assertNotOnHold(status);
}

/** Taking a waiting ticket accepts it; work already under way keeps its status. */
export const statusOnceTaken = (status: TicketStatus): TicketStatus =>
  status === 'waiting' ? 'accepted' : status;

/** The repair result that a status stands for, if it stands for one. */
export function repairResultOf(status: TicketStatus) {
  if (status === 'done') return 'ซ่อมสำเร็จ';
  if (status === 'need_replace') return 'ต้องเปลี่ยนใหม่';
  return null;
}

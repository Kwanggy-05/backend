// Asking for spare parts for a ticket, and deciding on those requests.
import type { McUser } from '../../types';
import type { RequestStatus } from './repository';
import type { MaterialRequestItem } from './types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole } from '../../shared/auth-guard';
import { nextMaterialRequestNo } from '../../shared/doc-number';
import { AppError } from '../../shared/errors';
import { positiveInteger, requiredId, text, textOrNull } from '../../shared/input';
import { findPart, moveStock } from '../inventory/parts.repository';
import { lockTicket } from '../tickets/repository';
import { recordIssuedParts } from '../tickets/service';
import { STATUS_IN_THAI, toRequest } from './mapper';
import * as repo from './repository';

export async function getMaterialRequests(): Promise<MaterialRequestItem[]> {
  return (await repo.listRequests(pool)).map(toRequest);
}

export async function createMaterialRequest(
  user: McUser | null,
  input: { ticketNo?: unknown; partId?: unknown; qty?: unknown; note?: unknown }
) {
  const actor = requireRole(user, ['reporter', 'technician', 'supervisor', 'admin']);
  const ticketNo = text(input.ticketNo);
  if (!ticketNo) throw new AppError('กรุณาเลือก Job');
  const partId = requiredId(input.partId, 'กรุณาเลือกอะไหล่');
  const qty = positiveInteger(input.qty, 'จำนวนต้องมากกว่า 0');

  const item = await withTransaction(async (client) => {
    const ticket = await lockTicket(client, ticketNo);
    if (!ticket) throw new AppError('ไม่พบ Job ที่เลือก');
    if (ticket.status === 'closed' || ticket.status === 'cancelled') {
      throw new AppError('ไม่สามารถขอเบิกอะไหล่ให้ใบงานที่ปิดหรือยกเลิกแล้วได้');
    }
    if (ticket.status === 'pending_cancel') {
      throw new AppError('ใบงานนี้อยู่ระหว่างรออนุมัติยกเลิก ไม่สามารถขอเบิกอะไหล่ได้');
    }
    const part = await findPart(client, partId);
    if (!part) throw new AppError('ไม่พบอะไหล่ที่เลือก');

    const requestNo = await nextMaterialRequestNo(client);
    const row = await repo.insertRequest(client, {
      requestNo,
      ticketId: ticket.id,
      part,
      qty,
      requester: actor,
      note: textOrNull(input.note),
    });
    await audit(client, actor, 'material_request.create', 'material_request', requestNo, {
      ticketNo,
      partCode: part.code,
      qty,
    });
    return toRequest(row);
  });
  return { item };
}

function assertUndecided(status: RequestStatus, issuedMessage: string) {
  if (status === 'erp_issued') throw new AppError(issuedMessage);
  if (status === 'rejected') throw new AppError('รายการนี้ถูกปฏิเสธแล้ว');
}

/** Approves a pending request. Nothing leaves stock until it is issued. */
export async function approveMaterialRequest(user: McUser | null, requestNo: string) {
  const actor = requireRole(user, ['supervisor', 'admin']);

  return withTransaction(async (client) => {
    const request = await repo.lockRequestStatus(client, requestNo);
    if (!request) throw new AppError('ไม่พบรายการขอเบิก');
    assertUndecided(request.status, 'รายการนี้เบิก ERP แล้ว');
    if (request.status === 'approved') throw new AppError('รายการนี้อนุมัติแล้ว');
    await repo.setApproved(client, request.id, actor.id);
    await audit(client, actor, 'material_request.approve', 'material_request', requestNo, {
      status: 'approved',
    });
    return { requestNo, status: STATUS_IN_THAI.approved };
  });
}

/** Takes the parts of an approved request out of stock, books their cost on the ticket and closes it. */
export async function issueMaterialRequest(user: McUser | null, requestNo: string) {
  const actor = requireRole(user, ['supervisor', 'admin']);

  return withTransaction(async (client) => {
    const request = await repo.lockRequest(client, requestNo);
    if (!request) throw new AppError('ไม่พบรายการขอเบิก');
    assertUndecided(request.status, 'รายการนี้เบิก ERP แล้ว');
    if (request.status !== 'approved') throw new AppError('กรุณาอนุมัติรายการก่อนเบิก ERP');
    if (request.stock_qty < request.qty) {
      throw new AppError(
        `สต๊อกอะไหล่ไม่เพียงพอ (คงเหลือ ${request.stock_qty} ${request.part_name})`
      );
    }

    const erpDocNo = request.erp_doc_no || `ERP-IS-${88250 + Number(request.id)}`;
    const partsCostAdded = request.qty * Number(request.cost_per_unit);
    const movement = (await moveStock(client, {
      partId: request.part_id,
      partName: request.part_name,
      type: 'issue',
      change: -request.qty,
      refDoc: erpDocNo,
      by: actor,
      note: `Material request ${requestNo}`,
    }))!;
    await repo.setIssued(client, request.id, erpDocNo, actor.id);
    const ticketStatus = await recordIssuedParts(
      client,
      { id: request.ticket_id, status: request.ticket_status },
      { cost: partsCostAdded, by: actor, note: `เบิกอะไหล่ ${requestNo} แล้ว กลับเข้าสู่การซ่อม` }
    );
    await audit(client, actor, 'material_request.issue', 'material_request', requestNo, {
      status: 'erp_issued',
      erpDocNo,
      qty: request.qty,
      stockAfter: movement.balance_after,
      ticketNo: request.ticket_no,
      ticketPartsCostAdded: partsCostAdded,
      ticketStatus,
    });
    return {
      requestNo,
      erpDocNo,
      status: STATUS_IN_THAI.erp_issued,
      ticketNo: request.ticket_no,
      ticketStatus,
      partsCostAdded,
    };
  });
}

export async function rejectMaterialRequest(user: McUser | null, requestNo: string, reason: unknown) {
  const actor = requireRole(user, ['supervisor', 'admin']);

  await withTransaction(async (client) => {
    const request = await repo.lockRequestStatus(client, requestNo);
    if (!request) throw new AppError('ไม่พบรายการขอเบิก');
    assertUndecided(request.status, 'ไม่สามารถปฏิเสธรายการที่เบิก ERP แล้ว');
    if (request.status === 'approved') throw new AppError('ไม่สามารถปฏิเสธรายการที่อนุมัติแล้ว');
    await repo.setRejected(client, request.id);
    await audit(client, actor, 'material_request.reject', 'material_request', requestNo, {
      reason: textOrNull(reason),
    });
  });
  return { requestNo, status: STATUS_IN_THAI.rejected };
}

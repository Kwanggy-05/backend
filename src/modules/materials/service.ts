// Asking for spare parts for a ticket, and deciding on those requests.
import type { PoolClient } from 'pg';
import type { McUser } from '../../types';
import type { RequestStatus } from './repository';
import type { DirectIssuedPart, MaterialRequestItem } from './types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { REPAIR_STAFF, MATERIAL_REQUESTERS, requireRole } from '../../shared/auth-guard';
import { nextMaterialRequestNo } from '../../shared/doc-number';
import { AppError } from '../../shared/errors';
import { positiveInteger, requiredId, text, textOrNull } from '../../shared/input';
import { findPart, lockParts, moveStock } from '../inventory/parts.repository';
import { insertNotification, notifyApprovers } from '../notifications/repository';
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
  const actor = requireRole(user, MATERIAL_REQUESTERS);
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
    await notifyApprovers(client, 'supervisors and admins', actor.id, {
      title: 'ขอเบิกอะไหล่ รออนุมัติ',
      message: `${requestNo} · ${part.name} ${qty} ${part.unit} · ${ticketNo}`,
      type: 'material_request',
      refType: 'ticket',
      refId: ticket.id,
    });
    return toRequest(row);
  });
  return { item };
}

function parseDirectIssueItems(value: unknown) {
  const rawItems = Array.isArray(value) ? value : [];
  if (rawItems.length === 0) throw new AppError('กรุณาเลือกอะไหล่ที่ต้องการเบิก');
  const merged = new Map<number, number>();
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') throw new AppError('กรุณาเลือกอะไหล่');
    const item = raw as { partId?: unknown; qty?: unknown };
    const partId = requiredId(item.partId, 'กรุณาเลือกอะไหล่');
    const qty = positiveInteger(item.qty, 'จำนวนต้องมากกว่า 0');
    merged.set(partId, (merged.get(partId) ?? 0) + qty);
  }
  return [...merged].map(([partId, qty]) => ({ partId, qty }));
}

/** Takes parts straight out of stock for a ticket, with no separate approval/issue step. */
export async function issueMaterialRequestDirect(
  user: McUser | null,
  input: { ticketNo?: unknown; items?: unknown; note?: unknown }
) {
  const actor = requireRole(user, REPAIR_STAFF);
  const ticketNo = text(input.ticketNo);
  if (!ticketNo) throw new AppError('กรุณาเลือก Job');
  const items = parseDirectIssueItems(input.items);
  const note = textOrNull(input.note) ?? 'เบิกอะไหล่จากใบงานโดยตรง';

  return withTransaction(async (client) => {
    // Lock parts before the ticket, in the same order as the approval-based issue flow.
    const lockedParts = await lockParts(
      client,
      items.map((item) => item.partId)
    );
    const ticket = await lockTicket(client, ticketNo);
    if (!ticket) throw new AppError('ไม่พบ Job ที่เลือก');
    if (ticket.status === 'closed' || ticket.status === 'cancelled') {
      throw new AppError('ไม่สามารถเบิกอะไหล่ให้ใบงานที่ปิดหรือยกเลิกแล้วได้');
    }
    if (ticket.status === 'pending_cancel') {
      throw new AppError('ใบงานนี้อยู่ระหว่างรออนุมัติยกเลิก ไม่สามารถเบิกอะไหล่ได้');
    }

    const partById = new Map(lockedParts.map((part) => [Number(part.id), part]));
    const lines = items.map((item) => {
      const part = partById.get(item.partId);
      if (!part) throw new AppError('ไม่พบอะไหล่ที่เลือก');
      if (part.stock_qty < item.qty) {
        throw new AppError(`สต๊อกอะไหล่ไม่เพียงพอ (คงเหลือ ${part.stock_qty} ${part.name})`);
      }
      return { item, part };
    });

    const issued: DirectIssuedPart[] = [];
    for (const { item, part } of lines) {
      const requestNo = await nextMaterialRequestNo(client);
      const row = await repo.insertRequest(client, {
        requestNo,
        ticketId: ticket.id,
        part: { id: part.id, code: part.code, name: part.name, unit: part.unit },
        qty: item.qty,
        requester: actor,
        note,
      });
      const erpDocNo = row.erp_doc_no || `ERP-IS-${88250 + Number(row.id)}`;
      await repo.setIssued(client, row.id, erpDocNo, actor.id);
      const movement = (await moveStock(client, {
        partId: part.id,
        partName: part.name,
        type: 'issue',
        change: -item.qty,
        refDoc: erpDocNo,
        by: actor,
        note: `Material request ${requestNo}`,
      }))!;
      const unitCost = Number(part.cost_per_unit);
      const amount = item.qty * unitCost;
      issued.push({
        requestNo,
        erpDocNo,
        partId: String(part.id),
        partCode: part.code,
        partName: part.name,
        qty: item.qty,
        unit: part.unit,
        unitCost,
        amount,
        stockAfter: movement.balance_after,
      });
      await audit(client, actor, 'material_request.direct_issue', 'material_request', requestNo, {
        ticketNo,
        partCode: part.code,
        qty: item.qty,
        erpDocNo,
        stockAfter: movement.balance_after,
        ticketPartsCostAdded: amount,
      });
    }

    const partsCostAdded = issued.reduce((sum, item) => sum + item.amount, 0);
    const requestNos = issued.map((item) => item.requestNo).join(', ');
    const ticketStatus = await recordIssuedParts(
      client,
      { id: ticket.id, status: ticket.status },
      {
        cost: partsCostAdded,
        by: actor,
        note: `เบิกอะไหล่ ${requestNos} แล้ว กลับเข้าสู่การซ่อม`,
      }
    );
    return { ticketNo, ticketStatus, partsCostAdded, items: issued };
  });
}

function assertUndecided(status: RequestStatus, issuedMessage: string) {
  if (status === 'erp_issued') throw new AppError(issuedMessage);
  if (status === 'rejected') throw new AppError('รายการนี้ถูกปฏิเสธแล้ว');
}

/** Tells whoever asked for the parts what was decided, unless they decided it themselves. */
async function notifyRequester(
  client: PoolClient,
  actor: McUser,
  requestNo: string,
  request: { requester_id: string | null; part_name: string; qty: number; unit: string; ticket_id: string },
  title: string,
  reason?: string | null
) {
  if (!request.requester_id || Number(request.requester_id) === actor.id) return;
  const parts = `${request.part_name} ${request.qty} ${request.unit}`;
  await insertNotification(client, {
    userId: request.requester_id,
    title,
    message: [requestNo, parts, reason].filter(Boolean).join(' · '),
    type: 'material_request',
    refType: 'ticket',
    refId: request.ticket_id,
  });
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
    await notifyRequester(client, actor, requestNo, request, 'คำขอเบิกได้รับอนุมัติ');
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
    await notifyRequester(client, actor, requestNo, request, 'จ่ายอะไหล่แล้ว');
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
    await notifyRequester(
      client,
      actor,
      requestNo,
      request,
      'คำขอเบิกไม่ได้รับอนุมัติ',
      textOrNull(reason)
    );
  });
  return { requestNo, status: STATUS_IN_THAI.rejected };
}

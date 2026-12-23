import type { MaterialRequestItem, McUser } from '../types';
import type { TicketStatus } from '../modules/tickets/types';

import { query, withTransaction } from '../db/client';

import { audit } from '../shared/audit';
import { requireActor } from '../shared/auth-guard';
import { nextMaterialRequestNo } from '../shared/doc-number';
import { AppError, errText } from '../shared/errors';
import { formatBuddhistMinutes } from '../shared/format';

// ----------------------------------------------------------------------

const MATERIAL_STATUS_TO_THAI: Record<string, MaterialRequestItem['status']> = {
  pending: 'รออนุมัติ',
  approved: 'อนุมัติแล้ว',
  erp_issued: 'เบิก ERP แล้ว',
  rejected: 'ปฏิเสธ',
};

export async function getMaterialRequests(): Promise<MaterialRequestItem[]> {
  const res = await query<{
    request_no: string;
    ticket_no: string;
    part_code: string;
    part_name: string;
    qty: number;
    unit: string;
    requester_name: string;
    status: string;
    erp_doc_no: string | null;
    created_at: Date;
    note: string | null;
    amount: string | null;
  }>(
    `SELECT mr.request_no, t.ticket_no, mr.part_code, mr.part_name,
            mr.qty, mr.unit, mr.requester_name, mr.status,
            mr.erp_doc_no, mr.created_at, mr.note,
            (mr.qty * COALESCE(sp.cost_per_unit, 0)) AS amount
     FROM material_requests mr
     JOIN tickets t ON t.id = mr.ticket_id
     LEFT JOIN spare_parts sp ON sp.id = mr.part_id
     ORDER BY mr.created_at ASC`
  );

  return res.rows.map((row) => ({
    id: row.request_no,
    jobId: row.ticket_no,
    partCode: row.part_code,
    partName: row.part_name,
    qty: row.qty,
    unit: row.unit,
    requester: row.requester_name,
    status: MATERIAL_STATUS_TO_THAI[row.status] ?? 'รออนุมัติ',
    erpDocNo: row.erp_doc_no ?? '-',
    createdAt: formatBuddhistMinutes(row.created_at) ?? '',
    note: row.note ?? '-',
    amount: Number(row.amount ?? 0),
  }));
}

export { MATERIAL_STATUS_TO_THAI };


// ----------------------------------------------------------------------
// Material request actions (moved from actions.ts)
// ----------------------------------------------------------------------

export async function createMaterialRequest(user: McUser | null, payload: {
  ticketNo: string;
  partId: string;
  qty: number;
  note?: string;
  requesterName?: string;
}) {
  try {
    const actor = requireActor(user, ['reporter', 'technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const qty = Math.floor(Number(payload.qty));
    if (!payload.ticketNo) return { ok: false as const, error: 'กรุณาเลือก Job' };
    if (!payload.partId) return { ok: false as const, error: 'กรุณาเลือกอะไหล่' };
    if (!Number.isFinite(qty) || qty <= 0) return { ok: false as const, error: 'จำนวนต้องมากกว่า 0' };

    const item = await withTransaction(async (client) => {
      const ticketRes = await client.query<{ id: number; ticket_no: string; status: TicketStatus }>(
        `SELECT id, ticket_no, status::text AS status FROM tickets WHERE ticket_no = $1 LIMIT 1`,
        [payload.ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบ Job ที่เลือก');
      if (ticketRes.rows[0].status === 'closed' || ticketRes.rows[0].status === 'cancelled') {
        throw new AppError('ไม่สามารถขอเบิกอะไหล่ให้ใบงานที่ปิดหรือยกเลิกแล้วได้');
      }

      const partRes = await client.query<{
        id: number;
        code: string;
        name: string;
        unit: string;
        cost_per_unit: string | number;
      }>(`SELECT id, code, name, unit, cost_per_unit FROM spare_parts WHERE id = $1 LIMIT 1`, [
        Number(payload.partId),
      ]);
      if (partRes.rowCount === 0) throw new AppError('ไม่พบอะไหล่ที่เลือก');
      const part = partRes.rows[0];

      const requestNo = await nextMaterialRequestNo(client);
      const note = (payload.note ?? '').trim();
      const inserted = await client.query<{ created_at: Date }>(
        `INSERT INTO material_requests (
           request_no, ticket_id, part_id, part_code, part_name, qty, unit,
           requester_id, requester_name, status, erp_doc_no, note
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', NULL, NULLIF($10, ''))
         RETURNING created_at`,
        [
          requestNo,
          ticketRes.rows[0].id,
          part.id,
          part.code,
          part.name,
          qty,
          part.unit,
          actorUser.id,
          actorUser.fullName,
          note,
        ]
      );

      await audit(null, actorUser, 'material_request.create', 'material_request', requestNo, {
        ticketNo: payload.ticketNo,
        partCode: part.code,
        qty,
      });

      const mapped: MaterialRequestItem = {
        id: requestNo,
        jobId: payload.ticketNo,
        partCode: part.code,
        partName: part.name,
        qty,
        unit: part.unit,
        requester: actorUser.fullName,
        status: 'รออนุมัติ',
        erpDocNo: '-',
        createdAt: formatBuddhistMinutes(inserted.rows[0].created_at) ?? '',
        note: note || '-',
        amount: qty * Number(part.cost_per_unit),
      };
      return mapped;
    });

    return { ok: true as const, item };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'สร้างรายการไม่สำเร็จ') };
  }
}

async function issueMaterialRequestInternal(user: McUser | null, 
  requestNo: string,
  allowedStatuses: string[],
  actionName: string
) {
  const actor = requireActor(user, ['supervisor', 'admin']);
  if ('error' in actor) return { ok: false as const, error: actor.error };
  const actorUser = actor.user;

  const result = await withTransaction(async (client) => {
    const res = await client.query<{
      id: number;
      request_no: string;
      status: string;
      qty: number;
      part_id: number;
      part_name: string;
      erp_doc_no: string | null;
      stock_qty: number;
      cost_per_unit: string | number;
      ticket_id: number;
      ticket_no: string;
      ticket_status: TicketStatus;
    }>(
      `SELECT mr.id, mr.request_no, mr.status::text AS status, mr.qty, mr.part_id,
              mr.part_name, mr.erp_doc_no, sp.stock_qty, sp.cost_per_unit,
              t.id AS ticket_id, t.ticket_no, t.status::text AS ticket_status
       FROM material_requests mr
       JOIN spare_parts sp ON sp.id = mr.part_id
       JOIN tickets t ON t.id = mr.ticket_id
       WHERE mr.request_no = $1
       FOR UPDATE OF mr, sp, t`,
      [requestNo]
    );
    if (res.rowCount === 0) throw new AppError('ไม่พบรายการขอเบิก');
    const row = res.rows[0];

    if (!allowedStatuses.includes(row.status)) {
      if (row.status === 'erp_issued') throw new AppError('รายการนี้เบิก ERP แล้ว');
      if (row.status === 'rejected') throw new AppError('รายการนี้ถูกปฏิเสธแล้ว');
      throw new AppError('สถานะรายการไม่สามารถดำเนินการได้');
    }
    if (row.stock_qty < row.qty) {
      throw new AppError(`สต๊อกอะไหล่ไม่เพียงพอ (คงเหลือ ${row.stock_qty} ${row.part_name})`);
    }

    const erpDocNo = row.erp_doc_no || `ERP-IS-${88250 + Number(row.id)}`;
    const newQty = row.stock_qty - row.qty;
    const partsCostAdded = row.qty * Number(row.cost_per_unit);

    await client.query(
      `UPDATE spare_parts SET stock_qty = $2, updated_at = now() WHERE id = $1`,
      [row.part_id, newQty]
    );
    await client.query(
      `INSERT INTO stock_movements (
         part_id, part_name, movement_type, quantity_change, balance_after,
         ref_doc, actor_id, actor_name, note
       )
       VALUES ($1, $2, 'issue', $3, $4, $5, $6, $7, $8)`,
      [
        row.part_id,
        row.part_name,
        -row.qty,
        newQty,
        erpDocNo,
        actorUser.id,
        actorUser.fullName,
        `Material request ${requestNo}`,
      ]
    );
    await client.query(
      `UPDATE material_requests
       SET status = 'erp_issued',
           erp_doc_no = $2,
           approved_by = COALESCE(approved_by, $3),
           approved_at = COALESCE(approved_at, now()),
           updated_at = now()
       WHERE id = $1`,
      [row.id, erpDocNo, actorUser.id]
    );

    const resumeRepair = row.ticket_status === 'waiting_parts';
    await client.query(
      `UPDATE tickets
       SET parts_cost = parts_cost + $2,
           status = CASE WHEN $3 THEN 'repairing'::ticket_status ELSE status END,
           updated_at = now()
       WHERE id = $1`,
      [row.ticket_id, partsCostAdded, resumeRepair]
    );
    if (resumeRepair) {
      await client.query(
        `INSERT INTO ticket_status_history (
           ticket_id, from_status, to_status, changed_by, changed_by_name, changed_at, note
         )
         VALUES ($1, 'waiting_parts', 'repairing', $2, $3, now(), $4)`,
        [row.ticket_id, actorUser.id, actorUser.fullName, `เบิกอะไหล่ ${requestNo} แล้ว กลับเข้าสู่การซ่อม`]
      );
    }

    await audit(client, actorUser, actionName, 'material_request', requestNo, {
      status: 'erp_issued',
      erpDocNo,
      qty: row.qty,
      stockAfter: newQty,
      ticketNo: row.ticket_no,
      ticketPartsCostAdded: partsCostAdded,
      ticketStatus: resumeRepair ? 'repairing' : row.ticket_status,
    });

    return {
      requestNo,
      erpDocNo,
      status: 'เบิก ERP แล้ว' as const,
      ticketNo: row.ticket_no,
      ticketStatus: resumeRepair ? ('repairing' as TicketStatus) : row.ticket_status,
      partsCostAdded,
    };
  });

  return { ok: true as const, ...result };
}

export async function approveMaterialRequest(user: McUser | null, requestNo: string) {
  try {
    return await issueMaterialRequestInternal(user, requestNo, ['pending'], 'material_request.approve');
  } catch (err) {
    return { ok: false as const, error: errText(err, 'อนุมัติไม่สำเร็จ') };
  }
}

export async function issueMaterialRequest(user: McUser | null, requestNo: string) {
  try {
    return await issueMaterialRequestInternal(user, requestNo, ['approved'], 'material_request.issue');
  } catch (err) {
    return { ok: false as const, error: errText(err, 'เบิก ERP ไม่สำเร็จ') };
  }
}

export async function rejectMaterialRequest(user: McUser | null, requestNo: string, reason?: string) {
  try {
    const actor = requireActor(user, ['supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    await withTransaction(async (client) => {
      const res = await client.query<{ id: number; status: string }>(
        `SELECT id, status::text AS status FROM material_requests WHERE request_no = $1 FOR UPDATE`,
        [requestNo]
      );
      if (res.rowCount === 0) throw new AppError('ไม่พบรายการขอเบิก');
      const row = res.rows[0];
      if (row.status === 'erp_issued') throw new AppError('ไม่สามารถปฏิเสธรายการที่เบิก ERP แล้ว');
      if (row.status === 'rejected') throw new AppError('รายการนี้ถูกปฏิเสธแล้ว');

      await client.query(
        `UPDATE material_requests SET status = 'rejected', updated_at = now() WHERE id = $1`,
        [row.id]
      );
      await audit(client, actorUser, 'material_request.reject', 'material_request', requestNo, {
        reason: (reason ?? '').trim() || null,
      });
    });

    return { ok: true as const, requestNo, status: 'ปฏิเสธ' as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'ปฏิเสธรายการไม่สำเร็จ') };
  }
}

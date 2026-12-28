// SQL about requests for spare parts.
import type { McUser } from '../../types';
import type { Queryable } from '../../db/client';
import type { TicketStatus } from '../tickets/types';

export type RequestStatus = 'pending' | 'approved' | 'erp_issued' | 'rejected';

export type RequestRow = {
  id: string;
  request_no: string;
  ticket_no: string;
  part_code: string;
  part_name: string;
  qty: number;
  unit: string;
  requester_name: string;
  status: RequestStatus;
  erp_doc_no: string | null;
  created_at: Date;
  note: string | null;
  cost_per_unit: string | null;
};

const SELECT_REQUEST = `
  SELECT mr.id, mr.request_no, t.ticket_no, mr.part_code, mr.part_name, mr.qty, mr.unit,
         mr.requester_name, mr.status::text AS status, mr.erp_doc_no, mr.created_at, mr.note,
         sp.cost_per_unit
  FROM material_requests mr
  JOIN tickets t ON t.id = mr.ticket_id
  LEFT JOIN spare_parts sp ON sp.id = mr.part_id`;

export async function listRequests(db: Queryable) {
  return (await db.query<RequestRow>(`${SELECT_REQUEST} ORDER BY mr.created_at ASC`)).rows;
}

export async function insertRequest(
  db: Queryable,
  r: {
    requestNo: string;
    ticketId: string;
    part: { id: string; code: string; name: string; unit: string };
    qty: number;
    requester: McUser;
    note: string | null;
  }
) {
  const inserted = await db.query<{ id: string }>(
    `INSERT INTO material_requests (
       request_no, ticket_id, part_id, part_code, part_name, qty, unit,
       requester_id, requester_name, status, note
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', $10)
     RETURNING id`,
    [
      r.requestNo,
      r.ticketId,
      r.part.id,
      r.part.code,
      r.part.name,
      r.qty,
      r.part.unit,
      r.requester.id,
      r.requester.fullName,
      r.note,
    ]
  );
  const res = await db.query<RequestRow>(`${SELECT_REQUEST} WHERE mr.id = $1`, [inserted.rows[0]!.id]);
  return res.rows[0]!;
}

/** Holds a request together with its part and ticket, because deciding it changes all three. */
export async function lockRequest(db: Queryable, requestNo: string) {
  const res = await db.query<{
    id: string;
    status: RequestStatus;
    requester_id: string | null;
    qty: number;
    unit: string;
    part_id: string;
    part_name: string;
    erp_doc_no: string | null;
    stock_qty: number;
    cost_per_unit: string;
    ticket_id: string;
    ticket_no: string;
    ticket_status: TicketStatus;
  }>(
    `SELECT mr.id, mr.status::text AS status, mr.requester_id, mr.qty, mr.unit,
            mr.part_id, mr.part_name, mr.erp_doc_no,
            sp.stock_qty, sp.cost_per_unit,
            t.id AS ticket_id, t.ticket_no, t.status::text AS ticket_status
     FROM material_requests mr
     JOIN spare_parts sp ON sp.id = mr.part_id
     JOIN tickets t ON t.id = mr.ticket_id
     WHERE mr.request_no = $1
     FOR UPDATE OF mr, sp, t`,
    [requestNo]
  );
  return res.rows[0] ?? null;
}

/** Holds only the request, which is enough to reject it even if its part no longer exists. */
export async function lockRequestStatus(db: Queryable, requestNo: string) {
  const res = await db.query<{
    id: string;
    status: RequestStatus;
    requester_id: string | null;
    qty: number;
    unit: string;
    part_name: string;
    ticket_id: string;
  }>(
    `SELECT id, status::text AS status, requester_id, qty, unit, part_name, ticket_id
     FROM material_requests WHERE request_no = $1 FOR UPDATE`,
    [requestNo]
  );
  return res.rows[0] ?? null;
}

export async function setApproved(db: Queryable, id: string, approverId: number) {
  await db.query(
    `UPDATE material_requests
     SET status = 'approved', approved_by = $2, approved_at = now(), updated_at = now()
     WHERE id = $1`,
    [id, approverId]
  );
}

/** An earlier approval keeps its approver and time. */
export async function setIssued(db: Queryable, id: string, erpDocNo: string, approverId: number) {
  await db.query(
    `UPDATE material_requests
     SET status = 'erp_issued',
         erp_doc_no = $2,
         approved_by = COALESCE(approved_by, $3),
         approved_at = COALESCE(approved_at, now()),
         updated_at = now()
     WHERE id = $1`,
    [id, erpDocNo, approverId]
  );
}

export async function setRejected(db: Queryable, id: string) {
  await db.query(
    `UPDATE material_requests SET status = 'rejected', updated_at = now() WHERE id = $1`,
    [id]
  );
}

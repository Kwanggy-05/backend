// Every SQL statement about repair tickets. Decisions belong in service.ts.
//
// PostgreSQL returns bigint ids as text, so ids are strings here.
import type { McUser } from '../../types';
import type { TicketExpenseType, TicketStatus } from './types';
import type { Queryable } from '../../db/client';
import type { Urgency } from './labels';
import type { SavedImage } from '../../shared/uploads';

export type TicketRow = {
  id: string;
  ticket_no: string;
  queue_no: number | null;
  created_at: Date;
  reporter_id: string | null;
  reporter_name: string;
  reporter_dept: string | null;
  reporter_phone: string | null;
  technician_id: string | null;
  technician_name: string | null;
  technician_phone: string | null;
  closer_name: string | null;
  working_with: string | null;
  service_receiver: string | null;
  category_name: string | null;
  section_name: string | null;
  zone_name: string | null;
  category_short: string | null;
  issue: string;
  device_name: string | null;
  location: string | null;
  category_id: string | null;
  section_id: string | null;
  zone_id: string | null;
  asset_id: string | null;
  asset_code: string | null;
  breakdown_group: string | null;
  urgency: string;
  status: TicketStatus;
  carried_over: boolean;
  critical: boolean;
  duration_hours: string | number;
  parts_cost: string | number;
  vat_cost: string | number;
  extra_cost: string | number;
  labor_cost: string | number;
  external_service_cost: string | number;
  travel_cost: string | number;
  repair_result: string | null;
  inspection_result: string | null;
  inspection_note: string | null;
  reporter_signature_url: string | null;
  reporter_signature_name: string | null;
  reporter_signed_at: Date | null;
  inspected_at: Date | null;
  vendor_name: string | null;
  vendor_phone: string | null;
  vendor_appointment_at: Date | null;
  vendor_quote_no: string | null;
  vendor_cost: string | number;
  vendor_note: string | null;
  replacement_reason: string | null;
  replacement_items: string | null;
  replacement_budget: string | number;
  replacement_approver: string | null;
  accepted_at: Date | null;
  closed_at: Date | null;
};

export type RepairLogRow = {
  id: string;
  ticket_id: string;
  by_name: string;
  logged_at: Date;
  detail: string;
};

export type StatusHistoryRow = {
  ticket_id: string;
  from_status: TicketStatus | null;
  to_status: TicketStatus;
  changed_at: Date;
};

export type AttachmentRow = {
  id: string;
  ticket_id: string;
  attachment_type: 'reporter_photo' | 'closing_photo';
  file_path: string;
  file_name: string | null;
};

type Option = { id: string; code: string; name: string };
type Technician = { id: string; full_name: string; phone: string | null };

// ---------------------------------------------------------------- lists

export async function listTickets(db: Queryable) {
  const res = await db.query<TicketRow>(
    `SELECT t.id, t.ticket_no, t.queue_no, t.created_at,
          t.reporter_id, t.reporter_name, t.reporter_dept, t.reporter_phone,
          t.technician_id, t.technician_name, t.technician_phone, t.closer_name,
          t.working_with, t.service_receiver,
          c.name AS category_name, s.name AS section_name, z.name AS zone_name,
          t.category_id, t.section_id, t.zone_id, t.asset_id,
          t.category_short, t.issue, t.device_name, t.location,
          t.asset_code, t.breakdown_group, t.urgency, t.status,
          t.carried_over, t.critical, t.duration_hours,
          t.parts_cost, t.vat_cost, t.extra_cost,
          t.labor_cost, t.external_service_cost, t.travel_cost,
          t.repair_result, t.inspection_result, t.inspection_note,
          t.reporter_signature_url, t.reporter_signature_name, t.reporter_signed_at,
          t.inspected_at, t.vendor_name, t.vendor_phone, t.vendor_appointment_at,
          t.vendor_quote_no, t.vendor_cost, t.vendor_note,
          t.replacement_reason, t.replacement_items, t.replacement_budget,
          t.replacement_approver,
          t.accepted_at, t.closed_at
   FROM tickets t
   LEFT JOIN master_data c ON c.id = t.category_id
   LEFT JOIN master_data s ON s.id = t.section_id
   LEFT JOIN master_data z ON z.id = t.zone_id
   ORDER BY t.created_at DESC`
  );
  return res.rows;
}

export async function listStatusHistory(db: Queryable) {
  const res = await db.query<StatusHistoryRow>(
    `SELECT ticket_id, from_status::text AS from_status, to_status::text AS to_status, changed_at
     FROM ticket_status_history
     ORDER BY ticket_id, changed_at, id`
  );
  return res.rows;
}

export async function listRepairLogs(db: Queryable) {
  const res = await db.query<RepairLogRow>(
    `SELECT id, ticket_id, by_name, logged_at, detail
     FROM ticket_repair_logs
     ORDER BY logged_at ASC`
  );
  return res.rows;
}

export async function listAttachments(db: Queryable) {
  const res = await db.query<AttachmentRow>(
    `SELECT id, ticket_id, attachment_type::text AS attachment_type, file_path, file_name
     FROM ticket_attachments
     ORDER BY ticket_id, attachment_type, sort_order, id`
  );
  return res.rows;
}

export async function listMasterOptions(db: Queryable, group: 'job_category' | 'zone' | 'section') {
  const res = await db.query<Option>(
    `SELECT id, code, name FROM master_data
     WHERE group_code = $1 AND is_active
     ORDER BY sort_order, code`,
    [group]
  );
  return res.rows;
}

export async function listAssetOptions(db: Queryable) {
  const res = await db.query<Option>(
    `SELECT id, asset_code AS code, name FROM assets
     WHERE is_active
     ORDER BY asset_code`
  );
  return res.rows;
}

export async function listTechnicians(db: Queryable) {
  const res = await db.query<Technician>(
    `SELECT id, full_name, phone FROM users
     WHERE is_technician AND account_status = 'active'
     ORDER BY full_name`
  );
  return res.rows;
}

// ---------------------------------------------------------------- lookups

export type LockedTicket = {
  id: string;
  status: TicketStatus;
  reporterId: number | null;
  technicianId: number | null;
  repairResult: string | null;
  vendorCost: number;
};

/** Finds a ticket and holds it until the transaction ends, so two people cannot change it at once. */
export async function lockTicket(db: Queryable, ticketNo: string): Promise<LockedTicket | null> {
  const res = await db.query(
    `SELECT id, status::text AS status, reporter_id, technician_id, repair_result, vendor_cost
     FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
    [ticketNo]
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    reporterId: row.reporter_id === null ? null : Number(row.reporter_id),
    technicianId: row.technician_id === null ? null : Number(row.technician_id),
    repairResult: row.repair_result,
    vendorCost: Number(row.vendor_cost ?? 0),
  };
}

export async function findMasterOption(db: Queryable, group: 'job_category' | 'zone', id: number) {
  const res = await db.query<Option>(
    `SELECT id, code, name FROM master_data WHERE id = $1 AND group_code = $2 AND is_active`,
    [id, group]
  );
  return res.rows[0] ?? null;
}

/** The job type for maintenance tickets, or else the first one in the list. */
export async function findPmCategory(db: Queryable) {
  const res = await db.query<Option>(
    `SELECT id, code, name FROM master_data
     WHERE group_code = 'job_category' AND is_active
     ORDER BY (code = 'JOB-PM-ASRS') DESC, sort_order, code
     LIMIT 1`
  );
  return res.rows[0] ?? null;
}

export async function findAsset(db: Queryable, id: number) {
  const res = await db.query<Option>(
    `SELECT id, asset_code AS code, name FROM assets WHERE id = $1 AND is_active`,
    [id]
  );
  return res.rows[0] ?? null;
}

export async function findTechnician(db: Queryable, id: number) {
  const res = await db.query<Technician>(
    `SELECT id, full_name, phone FROM users
     WHERE id = $1 AND is_technician AND account_status = 'active'`,
    [id]
  );
  return res.rows[0] ?? null;
}

export async function nextQueueNo(db: Queryable) {
  const res = await db.query<{ next: number }>(
    `SELECT COALESCE(MAX(queue_no), 0)::int + 1 AS next
     FROM tickets
     WHERE status NOT IN ('closed', 'cancelled')`
  );
  return res.rows[0]!.next;
}

export async function countClosingPhotos(db: Queryable, ticketId: string) {
  const res = await db.query<{ count: number; next_order: number }>(
    `SELECT COUNT(*)::int AS count, COALESCE(MAX(sort_order) + 1, 0)::int AS next_order
     FROM ticket_attachments
     WHERE ticket_id = $1 AND attachment_type = 'closing_photo'`,
    [ticketId]
  );
  return { count: res.rows[0]!.count, nextOrder: res.rows[0]!.next_order };
}

// ---------------------------------------------------------------- records around a ticket

export async function insertHistory(
  db: Queryable,
  entry: {
    ticketId: string;
    from: TicketStatus | null;
    to: TicketStatus;
    by: McUser;
    note: string | null;
  }
) {
  await db.query(
    `INSERT INTO ticket_status_history (ticket_id, from_status, to_status, changed_by, changed_by_name, note)
     VALUES ($1, $2::ticket_status, $3::ticket_status, $4, $5, $6)`,
    [entry.ticketId, entry.from, entry.to, entry.by.id, entry.by.fullName, entry.note]
  );
}

export async function insertAttachment(
  db: Queryable,
  entry: {
    ticketId: string;
    type: AttachmentRow['attachment_type'];
    image: SavedImage;
    uploadedBy: number;
    sortOrder: number;
  }
) {
  const { image } = entry;
  const res = await db.query<AttachmentRow>(
    `INSERT INTO ticket_attachments (
       ticket_id, attachment_type, file_path, file_name, mime_type, size_bytes,
       captured_at, uploaded_by, sort_order
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, ticket_id, attachment_type::text AS attachment_type, file_path, file_name`,
    [
      entry.ticketId,
      entry.type,
      image.filePath,
      image.fileName,
      image.mimeType,
      image.sizeBytes,
      image.capturedAt,
      entry.uploadedBy,
      entry.sortOrder,
    ]
  );
  return res.rows[0]!;
}

export async function latestRepairLog(db: Queryable, ticketId: string) {
  const res = await db.query<RepairLogRow>(
    `SELECT id, ticket_id, by_name, logged_at, detail
     FROM ticket_repair_logs
     WHERE ticket_id = $1
     ORDER BY logged_at DESC, id DESC
     LIMIT 1`,
    [ticketId]
  );
  return res.rows[0] ?? null;
}

export async function insertRepairLog(db: Queryable, ticketId: string, by: McUser, detail: string) {
  const res = await db.query<RepairLogRow>(
    `INSERT INTO ticket_repair_logs (ticket_id, by_user_id, by_name, detail)
     VALUES ($1, $2, $3, $4)
     RETURNING id, ticket_id, by_name, logged_at, detail`,
    [ticketId, by.id, by.fullName, detail]
  );
  await db.query(`UPDATE tickets SET updated_at = now() WHERE id = $1`, [ticketId]);
  return res.rows[0]!;
}

// ---------------------------------------------------------------- changes to a ticket

export type NewTicket = {
  ticketNo: string;
  queueNo: number;
  reporter: McUser;
  sectionId: string | number | null;
  categoryId: string;
  categoryShort: string;
  issue: string;
  deviceName: string | null;
  location: string | null;
  zoneId: string | number | null;
  assetId: string | null;
  assetCode: string | null;
  urgency: Urgency;
  /** The maintenance plan it was made from, if it was not reported by a person. */
  pmPlanId?: string;
};

export async function insertTicket(db: Queryable, t: NewTicket) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO tickets (
       ticket_no, queue_no, reporter_id, reporter_name, reporter_dept, reporter_phone,
       section_id, category_id, category_short, issue, device_name, location,
       zone_id, asset_id, asset_code, urgency, status, source, pm_plan_id, created_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
             $16::urgency_level, 'waiting', $17, $18, $3)
     RETURNING id`,
    [
      t.ticketNo,
      t.queueNo,
      t.reporter.id,
      t.reporter.fullName,
      t.reporter.department,
      t.reporter.phone,
      t.sectionId,
      t.categoryId,
      t.categoryShort,
      t.issue,
      t.deviceName,
      t.location,
      t.zoneId,
      t.assetId,
      t.assetCode,
      t.urgency,
      t.pmPlanId ? 'pm' : 'user',
      t.pmPlanId ?? null,
    ]
  );
  return res.rows[0]!.id;
}

/** Going back to repair clears the previous repair result; other steps keep it unless a new one is given. */
export async function setStatus(
  db: Queryable,
  ticketId: string,
  status: TicketStatus,
  repairResult: string | null
) {
  await db.query(
    `UPDATE tickets
     SET status = $2::ticket_status,
         repair_result = CASE WHEN $2::ticket_status = 'repairing' THEN NULL ELSE COALESCE($3, repair_result) END,
         accepted_at = CASE WHEN $2::ticket_status = 'repairing' THEN COALESCE(accepted_at, now()) ELSE accepted_at END,
         updated_at = now()
     WHERE id = $1`,
    [ticketId, status, repairResult]
  );
}

export async function setDetails(
  db: Queryable,
  ticketId: string,
  d: {
    categoryId: number;
    deviceName: string | null;
    location: string | null;
    zoneId: number | null;
    assetId: string | null;
    assetCode: string | null;
    breakdownGroup: string | null;
    urgency: Urgency;
    issue: string;
  }
) {
  await db.query(
    `UPDATE tickets
     SET category_id = $2,
         device_name = $3,
         location = $4,
         zone_id = $5,
         asset_id = $6,
         asset_code = $7,
         breakdown_group = $8,
         urgency = $9::urgency_level,
         issue = $10,
         updated_at = now()
     WHERE id = $1`,
    [
      ticketId,
      d.categoryId,
      d.deviceName,
      d.location,
      d.zoneId,
      d.assetId,
      d.assetCode,
      d.breakdownGroup,
      d.urgency,
      d.issue,
    ]
  );
}

/** Gives the ticket to a technician. Without an urgency the current one stays. */
export async function setTechnician(
  db: Queryable,
  ticketId: string,
  t: {
    technician: { id: string | number; name: string; phone: string | null };
    status: TicketStatus;
    accepted: boolean;
    urgency?: Urgency;
  }
) {
  await db.query(
    `UPDATE tickets
     SET technician_id = $2,
         technician_name = $3,
         technician_phone = $4,
         status = $5::ticket_status,
         accepted_at = CASE WHEN $6 THEN COALESCE(accepted_at, now()) ELSE accepted_at END,
         urgency = COALESCE($7::urgency_level, urgency),
         updated_at = now()
     WHERE id = $1`,
    [ticketId, t.technician.id, t.technician.name, t.technician.phone, t.status, t.accepted, t.urgency ?? null]
  );
}

export async function setCancelled(db: Queryable, ticketId: string) {
  await db.query(
    `UPDATE tickets
     SET status = 'cancelled', queue_no = NULL, updated_at = now()
     WHERE id = $1`,
    [ticketId]
  );
}

export async function setExpenses(
  db: Queryable,
  ticketId: string,
  totals: Record<TicketExpenseType, number>,
  extraCost: number
) {
  await db.query(
    `UPDATE tickets
     SET labor_cost = $2,
         external_service_cost = $3,
         travel_cost = $4,
         extra_cost = $5,
         updated_at = now()
     WHERE id = $1`,
    [ticketId, totals.labor, totals.external, totals.travel, extraCost]
  );
}

export async function setRepairTeam(
  db: Queryable,
  ticketId: string,
  workingWith: string | null,
  serviceReceiver: string | null
) {
  await db.query(
    `UPDATE tickets
     SET working_with = $2, service_receiver = $3, updated_at = now()
     WHERE id = $1`,
    [ticketId, workingWith, serviceReceiver]
  );
}

/** Also replaces the old vendor price inside extra_cost with the new one. */
export async function setVendor(
  db: Queryable,
  ticketId: string,
  v: {
    name: string;
    phone: string | null;
    appointmentAt: Date | null;
    quoteNo: string | null;
    cost: number;
    note: string | null;
  }
) {
  await db.query(
    `UPDATE tickets
     SET vendor_name = $2,
         vendor_phone = $3,
         vendor_appointment_at = $4,
         vendor_quote_no = $5,
         vendor_cost = $6,
         vendor_note = $7,
         extra_cost = labor_cost + external_service_cost + travel_cost + $6
           + GREATEST(extra_cost - labor_cost - external_service_cost - travel_cost - vendor_cost, 0),
         updated_at = now()
     WHERE id = $1`,
    [ticketId, v.name, v.phone, v.appointmentAt, v.quoteNo, v.cost, v.note]
  );
}

export async function setReplacement(
  db: Queryable,
  ticketId: string,
  r: { reason: string; items: string | null; budget: number; approver: string | null }
) {
  await db.query(
    `UPDATE tickets
     SET replacement_reason = $2,
         replacement_items = $3,
         replacement_budget = $4,
         replacement_approver = $5,
         repair_result = 'ต้องเปลี่ยนใหม่',
         updated_at = now()
     WHERE id = $1`,
    [ticketId, r.reason, r.items, r.budget, r.approver]
  );
}

/** Starts a new inspection, clearing what an earlier one recorded. */
export async function setWaitingInspection(db: Queryable, ticketId: string, repairResult: string) {
  await db.query(
    `UPDATE tickets
     SET status = 'waiting_inspect',
         repair_result = $2,
         inspection_result = NULL,
         inspection_note = NULL,
         reporter_signature_url = NULL,
         reporter_signature_name = NULL,
         reporter_signed_at = NULL,
         inspected_by = NULL,
         inspected_at = NULL,
         updated_at = now()
     WHERE id = $1`,
    [ticketId, repairResult]
  );
}

export async function setInspected(
  db: Queryable,
  ticketId: string,
  i: {
    status: TicketStatus;
    result: 'accepted' | 'rejected';
    note: string | null;
    signatureUrl: string;
    signerName: string;
    by: McUser;
  }
) {
  await db.query(
    `UPDATE tickets
     SET status = $2::ticket_status,
         inspection_result = $3,
         inspection_note = $4,
         reporter_signature_url = $5,
         reporter_signature_name = $6,
         reporter_signed_at = now(),
         inspected_by = $7,
         inspected_at = now(),
         updated_at = now()
     WHERE id = $1`,
    [ticketId, i.status, i.result, i.note, i.signatureUrl, i.signerName, i.by.id]
  );
}

/** Records who closed the ticket and when, and takes it out of the queue. */
export async function setClosed(db: Queryable, ticketId: string, by: McUser) {
  await db.query(
    `UPDATE tickets
     SET closed_at = now(),
         closer_id = COALESCE(closer_id, $2),
         closer_name = COALESCE(closer_name, $3),
         queue_no = NULL
     WHERE id = $1`,
    [ticketId, by.id, by.fullName]
  );
}

export async function addPartsCost(db: Queryable, ticketId: string, cost: number) {
  await db.query(
    `UPDATE tickets SET parts_cost = parts_cost + $2, updated_at = now() WHERE id = $1`,
    [ticketId, cost]
  );
}

/** Back to repairing after waiting for parts. */
export async function resumeRepair(db: Queryable, ticketId: string) {
  await db.query(`UPDATE tickets SET status = 'repairing' WHERE id = $1`, [ticketId]);
}

// ---------------------------------------------------------------- cancel requests

export type CancelRequestRow = {
  id: string;
  ticket_id: string;
  status: 'pending' | 'approved' | 'rejected';
  reason: string;
  previous_status: TicketStatus;
  requested_by: string | null;
  requested_by_name: string;
  requested_at: Date;
  reviewed_by_name: string | null;
  reviewed_at: Date | null;
};

export type CancelRequestListRow = CancelRequestRow & {
  ticket_no: string;
  ticket_issue: string;
  ticket_status: TicketStatus;
  ticket_category: string | null;
  ticket_location: string | null;
  reporter_name: string;
  technician_name: string | null;
};

const CANCEL_REQUEST_COLUMNS = `r.id, r.ticket_id, r.status, r.reason,
  r.previous_status::text AS previous_status, r.requested_by, r.requested_by_name,
  r.requested_at, r.reviewed_by_name, r.reviewed_at`;

export async function listCancelRequestsByTicket(db: Queryable) {
  const res = await db.query<CancelRequestRow>(
    `SELECT ${CANCEL_REQUEST_COLUMNS}
     FROM ticket_cancel_requests r
     ORDER BY r.requested_at ASC, r.id ASC`
  );
  return res.rows;
}

/** Every request, waiting ones first, then the newest. */
export async function listCancelRequests(db: Queryable) {
  const res = await db.query<CancelRequestListRow>(
    `SELECT ${CANCEL_REQUEST_COLUMNS},
            t.ticket_no, t.issue AS ticket_issue, t.status::text AS ticket_status,
            c.name AS ticket_category, t.location AS ticket_location,
            t.reporter_name, t.technician_name
     FROM ticket_cancel_requests r
     JOIN tickets t ON t.id = r.ticket_id
     LEFT JOIN master_data c ON c.id = t.category_id
     ORDER BY (r.status = 'pending') DESC, r.requested_at DESC, r.id DESC`
  );
  return res.rows;
}

export async function insertCancelRequest(
  db: Queryable,
  entry: { ticketId: string; by: McUser; reason: string; previousStatus: TicketStatus }
) {
  const res = await db.query<CancelRequestRow>(
    `INSERT INTO ticket_cancel_requests AS r
       (ticket_id, requested_by, requested_by_name, reason, status, previous_status)
     VALUES ($1, $2, $3, $4, 'pending', $5::ticket_status)
     RETURNING ${CANCEL_REQUEST_COLUMNS}`,
    [entry.ticketId, entry.by.id, entry.by.fullName, entry.reason, entry.previousStatus]
  );
  return res.rows[0]!;
}

/** The ticket a request is about, so the ticket can be locked before the request. */
export async function findCancelRequestTicketNo(db: Queryable, requestId: number) {
  const res = await db.query<{ ticket_no: string }>(
    `SELECT t.ticket_no FROM ticket_cancel_requests r JOIN tickets t ON t.id = r.ticket_id
     WHERE r.id = $1`,
    [requestId]
  );
  return res.rows[0]?.ticket_no ?? null;
}

export async function lockCancelRequest(db: Queryable, requestId: number) {
  const res = await db.query<CancelRequestRow>(
    `SELECT ${CANCEL_REQUEST_COLUMNS} FROM ticket_cancel_requests r WHERE r.id = $1 FOR UPDATE`,
    [requestId]
  );
  return res.rows[0] ?? null;
}

export async function setCancelRequestReviewed(
  db: Queryable,
  requestId: string,
  status: 'approved' | 'rejected',
  by: McUser
) {
  const res = await db.query<CancelRequestRow>(
    `UPDATE ticket_cancel_requests AS r
     SET status = $2, reviewed_by = $3, reviewed_by_name = $4, reviewed_at = now()
     WHERE r.id = $1
     RETURNING ${CANCEL_REQUEST_COLUMNS}`,
    [requestId, status, by.id, by.fullName]
  );
  return res.rows[0]!;
}

/** Puts a ticket on hold, or back to where it was. Nothing else about it changes. */
export async function setHoldStatus(db: Queryable, ticketId: string, status: TicketStatus) {
  await db.query(
    `UPDATE tickets SET status = $2::ticket_status, updated_at = now() WHERE id = $1`,
    [ticketId, status]
  );
}

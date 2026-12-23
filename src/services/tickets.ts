import type {
  McUser,
  RepairTicket,
  TicketStatus,
  TicketPhoto,
  ReplacementDetailsPayload,
  TicketExpenseInput,
  TicketExpenseType,
  TicketFormOptions,
  UpdateTicketDetailsPayload,
  VendorDetailsPayload,
} from '../types';

import { query, withTransaction } from '../db/client';

import { audit } from '../shared/audit';
import { requireActor } from '../shared/auth-guard';
import { nextTicketNo } from '../shared/doc-number';
import { AppError, errText, type ActionResult } from '../shared/errors';
import { formFile, formFiles, formString } from '../shared/form-data';
import {
  formatBuddhistFull,
  formatBuddhistMinutes,
  formatBuddhistShort,
  formatDurationText,
  parseLocalDateTime,
} from '../shared/format';
import { saveImageFile, validateImageFile } from '../shared/uploads';

// ----------------------------------------------------------------------

type TicketRow = {
  id: number;
  ticket_no: string;
  queue_no: number | null;
  created_at: Date;
  reporter_id: number | null;
  reporter_name: string;
  reporter_dept: string | null;
  reporter_phone: string | null;
  technician_id: number | null;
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
  category_id: number | null;
  section_id: number | null;
  zone_id: number | null;
  asset_id: number | null;
  asset_code: string | null;
  breakdown_group: string | null;
  urgency: string;
  status: RepairTicket['status'];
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

const URGENCY_TO_THAI: Record<string, 'ปกติ' | 'เร่งด่วน' | 'วิกฤต'> = {
  normal: 'ปกติ',
  urgent: 'เร่งด่วน',
  critical: 'วิกฤต',
};

export async function getTickets(): Promise<RepairTicket[]> {
  const [ticketsRes, logsRes, attachmentsRes] = await Promise.all([
    query<TicketRow>(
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
    ),
    query<{
      id: number;
      ticket_id: number;
      by_name: string;
      logged_at: Date;
      detail: string;
    }>(
      `SELECT id, ticket_id, by_name, logged_at, detail
       FROM ticket_repair_logs
       ORDER BY logged_at ASC`
    ),
    query<{
      id: number;
      ticket_id: number;
      attachment_type: 'reporter_photo' | 'closing_photo';
      file_path: string;
      file_name: string | null;
    }>(
      `SELECT id, ticket_id, attachment_type::text AS attachment_type, file_path, file_name
       FROM ticket_attachments
       ORDER BY ticket_id, attachment_type, sort_order, id`
    ),
  ]);

  const logsByTicket = new Map<number, RepairTicket['repairLogs']>();
  for (const log of logsRes.rows) {
    const list = logsByTicket.get(log.ticket_id) ?? [];
    list.push({
      id: String(log.id),
      by: log.by_name,
      at: formatBuddhistFull(log.logged_at) ?? '',
      detail: log.detail,
    });
    logsByTicket.set(log.ticket_id, list);
  }

  const photosByTicket = new Map<number, RepairTicket['photos']>();
  for (const photo of attachmentsRes.rows) {
    const list = photosByTicket.get(photo.ticket_id) ?? [];
    list.push({
      id: String(photo.id),
      type: photo.attachment_type,
      url: photo.file_path,
      fileName: photo.file_name ?? undefined,
    });
    photosByTicket.set(photo.ticket_id, list);
  }

  return ticketsRes.rows.map((row) => ({
    id: row.ticket_no,
    queueNo: row.queue_no,
    createdAt: formatBuddhistFull(row.created_at) ?? '',
    createdShort: formatBuddhistShort(row.created_at) ?? '',
    reporterId: row.reporter_id !== null ? String(row.reporter_id) : undefined,
    reporterName: row.reporter_name,
    reporterDept: row.reporter_dept ?? '',
    technicianName: row.technician_name ?? '-',
    technicianId: row.technician_id !== null ? String(row.technician_id) : undefined,
    closerName: row.closer_name ?? undefined,
    reporterPhone: row.reporter_phone ?? undefined,
    technicianPhone: row.technician_phone ?? undefined,
    deviceName: row.device_name ?? undefined,
    zone: row.zone_name ?? undefined,
    assetCode: row.asset_code ?? undefined,
    breakdownGroup: row.breakdown_group ?? undefined,
    urgency: URGENCY_TO_THAI[row.urgency] ?? 'ปกติ',
    workingWith: row.working_with ?? undefined,
    serviceReceiver: row.service_receiver ?? undefined,
    repairLogs: logsByTicket.get(row.id),
    photos: photosByTicket.get(row.id) ?? [],
    section: (row.section_name ?? '-') as RepairTicket['section'],
    category: (row.category_name ?? '-') as RepairTicket['category'],
    categoryId: row.category_id !== null ? String(row.category_id) : undefined,
    sectionId: row.section_id !== null ? String(row.section_id) : undefined,
    zoneId: row.zone_id !== null ? String(row.zone_id) : undefined,
    assetId: row.asset_id !== null ? String(row.asset_id) : undefined,
    categoryShort: row.category_short ?? '',
    issue: row.issue,
    location: row.location ?? '',
    durationText: formatDurationText(Number(row.duration_hours)),
    durationHours: Number(row.duration_hours),
    status: row.status,
    carriedOver: row.carried_over,
    critical: row.critical,
    partsCost: Number(row.parts_cost),
    extraCost: Number(row.extra_cost),
    vatCost: Number(row.vat_cost),
    laborCost: Number(row.labor_cost),
    externalServiceCost: Number(row.external_service_cost),
    travelCost: Number(row.travel_cost),
    repairResult: row.repair_result ?? undefined,
    inspectionResult: row.inspection_result ?? undefined,
    inspectionNote: row.inspection_note ?? undefined,
    reporterSignatureUrl: row.reporter_signature_url ?? undefined,
    reporterSignatureName: row.reporter_signature_name ?? undefined,
    reporterSignedAt: row.reporter_signed_at
      ? (formatBuddhistFull(row.reporter_signed_at) ?? undefined)
      : undefined,
    inspectedAt: row.inspected_at ? (formatBuddhistFull(row.inspected_at) ?? undefined) : undefined,
    vendorName: row.vendor_name ?? undefined,
    vendorPhone: row.vendor_phone ?? undefined,
    vendorAppointmentAt: row.vendor_appointment_at
      ? (formatBuddhistFull(row.vendor_appointment_at) ?? undefined)
      : undefined,
    vendorQuoteNo: row.vendor_quote_no ?? undefined,
    vendorCost: Number(row.vendor_cost),
    vendorNote: row.vendor_note ?? undefined,
    replacementReason: row.replacement_reason ?? undefined,
    replacementItems: row.replacement_items ?? undefined,
    replacementBudget: Number(row.replacement_budget),
    replacementApprover: row.replacement_approver ?? undefined,
    acceptedAt: row.accepted_at ? (formatBuddhistFull(row.accepted_at) ?? undefined) : undefined,
    closedAt: row.closed_at ? (formatBuddhistFull(row.closed_at) ?? undefined) : undefined,
  }));
}

export { URGENCY_TO_THAI };


// ----------------------------------------------------------------------
// Ticket constants and actions (moved from actions.ts)
// ----------------------------------------------------------------------

const TICKET_STATUSES: TicketStatus[] = [
  'waiting',
  'accepted',
  'repairing',
  'waiting_parts',
  'waiting_vendor',
  'done',
  'need_replace',
  'waiting_inspect',
  'closed',
  'cancelled',
];

const STATUS_LABELS: Record<TicketStatus, string> = {
  waiting: 'รอช่างรับ',
  accepted: 'รับงาน',
  repairing: 'กำลังซ่อม',
  waiting_parts: 'รออะไหล่',
  waiting_vendor: 'รอผู้รับเหมา',
  done: 'ซ่อมเสร็จ',
  need_replace: 'ต้องเปลี่ยนใหม่',
  waiting_inspect: 'รอตรวจรับ',
  closed: 'ปิดงาน',
  cancelled: 'ยกเลิกงาน',
};

// เส้นทางสถานะตาม Flowchart — การส่งตรวจรับ/ปิดงานมี action เฉพาะแยกต่างหาก
const ALLOWED_STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  waiting: [],
  accepted: ['repairing'],
  repairing: ['waiting_parts', 'waiting_vendor', 'done', 'need_replace'],
  waiting_parts: ['repairing'],
  waiting_vendor: ['repairing'],
  done: ['repairing', 'need_replace'],
  need_replace: ['repairing', 'done'],
  waiting_inspect: ['repairing'],
  closed: [],
  cancelled: [],
};

const CATEGORY_SHORT_BY_CODE: Record<string, string> = {
  'JOB-EL': 'ไฟ',
  'JOB-IT': 'ไอ',
  'JOB-GEN': 'ซ่',
  'JOB-UTIL': 'สา',
  'JOB-ASRS': 'AS',
  'JOB-PM-ASRS': 'PM',
};

const URGENCY_FROM_THAI: Record<string, 'normal' | 'urgent' | 'critical'> = {
  ปกติ: 'normal',
  เร่งด่วน: 'urgent',
  วิกฤต: 'critical',
  normal: 'normal',
  urgent: 'urgent',
  critical: 'critical',
};

export async function getTicketFormOptions(user: McUser | null): Promise<TicketFormOptions> {
  const actor = requireActor(user);
  if ('error' in actor) {
    return { categories: [], zones: [], sections: [], assets: [], technicians: [] };
  }

  const [cats, zones, sections, assets, technicians] = await Promise.all([
    query<{ id: number; code: string; name: string }>(
      `SELECT id, code, name FROM master_data
       WHERE group_code = 'job_category' AND is_active
       ORDER BY sort_order, code`
    ),
    query<{ id: number; code: string; name: string }>(
      `SELECT id, code, name FROM master_data
       WHERE group_code = 'zone' AND is_active
       ORDER BY sort_order, code`
    ),
    query<{ id: number; code: string; name: string }>(
      `SELECT id, code, name FROM master_data
       WHERE group_code = 'section' AND is_active
       ORDER BY sort_order, code`
    ),
    query<{ id: number; code: string; name: string }>(
      `SELECT id, asset_code AS code, name FROM assets
       WHERE is_active
       ORDER BY asset_code`
    ),
    query<{ id: number; full_name: string; phone: string | null }>(
      `SELECT id, full_name, phone FROM users
       WHERE is_technician AND account_status = 'active'
       ORDER BY full_name`
    ),
  ]);

  return {
    categories: cats.rows.map((r) => ({ id: String(r.id), code: r.code, name: r.name })),
    zones: zones.rows.map((r) => ({ id: String(r.id), code: r.code, name: r.name })),
    sections: sections.rows.map((r) => ({ id: String(r.id), code: r.code, name: r.name })),
    assets: assets.rows.map((r) => ({ id: String(r.id), code: r.code, name: r.name })),
    technicians: technicians.rows.map((r) => ({
      id: String(r.id),
      name: r.full_name,
      phone: r.phone ?? undefined,
    })),
  };
}

// ----------------------------------------------------------------------
// Tickets
// ----------------------------------------------------------------------

export async function createTicket(user: McUser | null, formData: FormData): Promise<ActionResult<{ ticketNo: string }>> {
  try {
    const actor = requireActor(user, ['reporter', 'technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false, error: actor.error };
    const actorUser = actor.user;

    const categoryIdRaw = formString(formData, 'categoryId');
    const categoryId = Number(categoryIdRaw);
    if (!categoryIdRaw || !Number.isInteger(categoryId)) {
      return { ok: false, error: 'กรุณาเลือกประเภทงาน' };
    }

    const issue = formString(formData, 'issue');
    if (!issue) return { ok: false, error: 'กรุณาระบุปัญหาที่พบ' };

    const location = formString(formData, 'location') || null;
    const deviceNameInput = formString(formData, 'deviceName');
    const urgencyRaw = formString(formData, 'urgency') || 'normal';
    const urgency = URGENCY_FROM_THAI[urgencyRaw];
    if (!urgency) return { ok: false, error: 'ระดับความเร่งด่วนไม่ถูกต้อง' };

    const zoneIdRaw = formString(formData, 'zoneId');
    const zoneId = zoneIdRaw ? Number(zoneIdRaw) : null;
    if (zoneIdRaw && !Number.isInteger(zoneId)) return { ok: false, error: 'โซนไม่ถูกต้อง' };

    const assetIdRaw = formString(formData, 'assetId');
    const assetId = assetIdRaw ? Number(assetIdRaw) : null;
    if (assetIdRaw && !Number.isInteger(assetId)) return { ok: false, error: 'อุปกรณ์ไม่ถูกต้อง' };

    const photoFiles = formFiles(formData, 'photos');
    if (photoFiles.length === 0) {
      return { ok: false, error: 'กรุณาแนบรูปงานที่แจ้งซ่อมอย่างน้อย 1 รูป' };
    }
    for (const file of photoFiles) validateImageFile(file);

    const ticketNo = await withTransaction(async (client) => {
      const categoryRes = await client.query<{ id: number; code: string; name: string }>(
        `SELECT id, code, name FROM master_data
         WHERE id = $1 AND group_code = 'job_category' AND is_active
         LIMIT 1`,
        [categoryId]
      );
      if (categoryRes.rowCount === 0) throw new AppError('ไม่พบประเภทงานที่เลือก');
      const category = categoryRes.rows[0];

      let zoneIdNum: number | null = null;
      if (zoneId !== null) {
        const zoneRes = await client.query(
          `SELECT id FROM master_data WHERE id = $1 AND group_code = 'zone' AND is_active`,
          [zoneId]
        );
        if (zoneRes.rowCount === 0) throw new AppError('ไม่พบโซนที่เลือก');
        zoneIdNum = zoneId;
      }

      let assetIdNum: number | null = null;
      let assetCode: string | null = null;
      let deviceName = deviceNameInput || null;
      if (assetId !== null) {
        const assetRes = await client.query<{ id: number; asset_code: string; name: string }>(
          `SELECT id, asset_code, name FROM assets WHERE id = $1 AND is_active LIMIT 1`,
          [assetId]
        );
        if (assetRes.rowCount === 0) throw new AppError('ไม่พบอุปกรณ์ที่เลือก');
        assetIdNum = assetRes.rows[0].id;
        assetCode = assetRes.rows[0].asset_code;
        if (!deviceName) deviceName = assetRes.rows[0].name;
      }

      let sectionId = actorUser.sectionId;
      if (sectionId === null) {
        const secRes = await client.query<{ id: number }>(
          `SELECT id FROM master_data
           WHERE group_code = 'section' AND is_active
           ORDER BY sort_order, code
           LIMIT 1`
        );
        sectionId = secRes.rows[0]?.id ?? null;
      }

      const no = await nextTicketNo(client);
      const queueRes = await client.query<{ next_queue: number }>(
        `SELECT COALESCE(MAX(queue_no), 0)::int + 1 AS next_queue
         FROM tickets
         WHERE status NOT IN ('closed', 'cancelled')`
      );
      const queueNo = Number(queueRes.rows[0]?.next_queue ?? 1);
      const categoryShort = CATEGORY_SHORT_BY_CODE[category.code] ?? category.name.slice(0, 2);

      const inserted = await client.query<{ id: number }>(
        `INSERT INTO tickets (
           ticket_no, queue_no, reporter_id, reporter_name, reporter_dept, reporter_phone,
           section_id, category_id, category_short, issue, device_name, location,
           zone_id, asset_id, asset_code, urgency, status, source, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::urgency_level, 'waiting', 'user', $3)
         RETURNING id`,
        [
          no,
          queueNo,
          actorUser.id,
          actorUser.fullName,
          actorUser.department,
          actorUser.phone,
          sectionId,
          category.id,
          categoryShort,
          issue,
          deviceName,
          location,
          zoneIdNum,
          assetIdNum,
          assetCode,
          urgency,
        ]
      );
      const ticketId = inserted.rows[0].id;

      await client.query(
        `INSERT INTO ticket_status_history (ticket_id, from_status, to_status, changed_by, changed_by_name, note)
         VALUES ($1, NULL, 'waiting', $2, $3, 'สร้างใบแจ้งซ่อม')`,
        [ticketId, actorUser.id, actorUser.fullName]
      );

      for (let i = 0; i < photoFiles.length; i += 1) {
        const saved = await saveImageFile(photoFiles[i], `tickets/${no}`);
        await client.query(
          `INSERT INTO ticket_attachments (
             ticket_id, attachment_type, file_path, file_name, mime_type, size_bytes,
             captured_at, uploaded_by, sort_order
           )
           VALUES ($1, 'reporter_photo', $2, $3, $4, $5, $6, $7, $8)`,
          [
            ticketId,
            saved.filePath,
            saved.fileName,
            saved.mimeType,
            saved.sizeBytes,
            saved.capturedAt,
            actorUser.id,
            i,
          ]
        );
      }

      await client.query(
        `INSERT INTO notifications (user_id, title, message, type, ref_type, ref_id)
         VALUES (NULL, 'ใบแจ้งซ่อมใหม่', $1, 'ticket_created', 'ticket', $2)`,
        [`${no} · ${issue}`, ticketId]
      );

      await audit(client, actorUser, 'ticket.create', 'ticket', no, {
        categoryId: category.id,
        urgency,
        sectionId,
        zoneId: zoneIdNum,
        assetId: assetIdNum,
        attachmentCount: photoFiles.length,
      });

      return no;
    });

    return { ok: true, ticketNo };
  } catch (err) {
    return { ok: false, error: errText(err, 'สร้างใบแจ้งซ่อมไม่สำเร็จ') };
  }
}

export async function updateTicketStatus(user: McUser | null, ticketNo: string, status: string) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    if (!TICKET_STATUSES.includes(status as TicketStatus)) {
      return { ok: false as const, error: 'สถานะไม่ถูกต้อง' };
    }
    const nextStatus = status as TicketStatus;

    const result = await withTransaction(async (client) => {
      const ticketRes = await client.query<{ id: number; status: TicketStatus }>(
        `SELECT id, status::text AS status FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];

      if (row.status !== nextStatus) {
        if (!ALLOWED_STATUS_TRANSITIONS[row.status].includes(nextStatus)) {
          throw new AppError(
            `ไม่สามารถเปลี่ยนสถานะจาก "${STATUS_LABELS[row.status]}" เป็น "${STATUS_LABELS[nextStatus]}" ได้ตามขั้นตอนงาน`
          );
        }

        const repairResult =
          nextStatus === 'done'
            ? 'ซ่อมสำเร็จ'
            : nextStatus === 'need_replace'
              ? 'ต้องเปลี่ยนใหม่'
              : null;

        await client.query(
          `UPDATE tickets
           SET status = $2::ticket_status,
               repair_result = CASE
                 WHEN $2::ticket_status = 'repairing' THEN NULL
                 WHEN $5::text IS NOT NULL THEN $5::text
                 ELSE repair_result
               END,
               updated_at = now(),
               queue_no = CASE WHEN $2::ticket_status IN ('closed', 'cancelled') THEN NULL ELSE queue_no END,
               closed_at = CASE WHEN $2::ticket_status = 'closed' THEN COALESCE(closed_at, now()) ELSE closed_at END,
               closer_id = CASE WHEN $2::ticket_status = 'closed' THEN COALESCE(closer_id, $3) ELSE closer_id END,
               closer_name = CASE WHEN $2::ticket_status = 'closed' THEN COALESCE(closer_name, $4) ELSE closer_name END,
               accepted_at = CASE WHEN $2::ticket_status IN ('accepted', 'repairing') THEN COALESCE(accepted_at, now()) ELSE accepted_at END
           WHERE id = $1`,
          [row.id, nextStatus, actorUser.id, actorUser.fullName, repairResult]
        );

        await client.query(
          `INSERT INTO ticket_status_history (
             ticket_id, from_status, to_status, changed_by, changed_by_name, changed_at, note
           )
           VALUES ($1, $2::ticket_status, $3::ticket_status, $4, $5, now(), $6)`,
          [
            row.id,
            row.status,
            nextStatus,
            actorUser.id,
            actorUser.fullName,
            repairResult ? `บันทึกผลการซ่อม: ${repairResult}` : null,
          ]
        );

        await client.query(
          `INSERT INTO notifications (user_id, title, message, type, ref_type, ref_id)
           VALUES (NULL, 'อัปเดตสถานะงาน', $1, 'ticket_status', 'ticket', $2)`,
          [`${ticketNo} → ${STATUS_LABELS[nextStatus]}`, row.id]
        );

        await audit(client, actorUser, 'ticket.status_change', 'ticket', ticketNo, {
          from: row.status,
          to: nextStatus,
        });
      }

      return row.id;
    });

    void result;
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกสถานะไม่สำเร็จ') };
  }
}


export async function updateTicketDetails(user: McUser | null, ticketNo: string, payload: UpdateTicketDetailsPayload) {
  try {
    const actor = requireActor(user, ['technician', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const issue = (payload.issue ?? '').trim();
    if (!issue) return { ok: false as const, error: 'กรุณาระบุอาการที่พบ' };

    const categoryId = Number(payload.categoryId);
    if (!payload.categoryId || !Number.isInteger(categoryId)) {
      return { ok: false as const, error: 'กรุณาเลือกประเภทงาน' };
    }

    const urgencyRaw = (payload.urgency ?? 'normal').trim();
    const urgency = URGENCY_FROM_THAI[urgencyRaw];
    if (!urgency) return { ok: false as const, error: 'ระดับความเร่งด่วนไม่ถูกต้อง' };

    const zoneIdRaw = (payload.zoneId ?? '').trim();
    const zoneId = zoneIdRaw ? Number(zoneIdRaw) : null;
    if (zoneIdRaw && !Number.isInteger(zoneId)) {
      return { ok: false as const, error: 'โซนไม่ถูกต้อง' };
    }

    const assetIdRaw = (payload.assetId ?? '').trim();
    const assetId = assetIdRaw ? Number(assetIdRaw) : null;
    if (assetIdRaw && !Number.isInteger(assetId)) {
      return { ok: false as const, error: 'อุปกรณ์ไม่ถูกต้อง' };
    }

    await withTransaction(async (client) => {
      const ticketRes = await client.query<{ id: number }>(
        `SELECT id FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const ticketId = ticketRes.rows[0].id;

      const categoryRes = await client.query<{ id: number }>(
        `SELECT id FROM master_data WHERE id = $1 AND group_code = 'job_category' AND is_active`,
        [categoryId]
      );
      if (categoryRes.rowCount === 0) throw new AppError('ไม่พบประเภทงานที่เลือก');

      let zoneIdNum: number | null = null;
      if (zoneId !== null) {
        const zoneRes = await client.query(
          `SELECT id FROM master_data WHERE id = $1 AND group_code = 'zone' AND is_active`,
          [zoneId]
        );
        if (zoneRes.rowCount === 0) throw new AppError('ไม่พบโซนที่เลือก');
        zoneIdNum = zoneId;
      }

      let assetIdNum: number | null = null;
      let assetCode = (payload.assetCode ?? '').trim() || null;
      if (assetId !== null) {
        const assetRes = await client.query<{ id: number; asset_code: string }>(
          `SELECT id, asset_code FROM assets WHERE id = $1 AND is_active LIMIT 1`,
          [assetId]
        );
        if (assetRes.rowCount === 0) throw new AppError('ไม่พบอุปกรณ์ที่เลือก');
        assetIdNum = assetRes.rows[0].id;
        assetCode = assetRes.rows[0].asset_code;
      }

      await client.query(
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
          categoryId,
          (payload.deviceName ?? '').trim() || null,
          (payload.location ?? '').trim() || null,
          zoneIdNum,
          assetIdNum,
          assetCode,
          (payload.breakdownGroup ?? '').trim() || null,
          urgency,
          issue,
        ]
      );

      await audit(client, actorUser, 'ticket.edit', 'ticket', ticketNo, {
        categoryId,
        deviceName: (payload.deviceName ?? '').trim() || null,
        location: (payload.location ?? '').trim() || null,
        zoneId: zoneIdNum,
        assetId: assetIdNum,
        assetCode,
        breakdownGroup: (payload.breakdownGroup ?? '').trim() || null,
        urgency,
      });
    });

    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกการแก้ไขไม่สำเร็จ') };
  }
}


export async function acceptTicket(user: McUser | null, ticketNo: string) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const result = await withTransaction(async (client) => {
      const ticketRes = await client.query<{
        id: number;
        status: TicketStatus;
        technician_id: number | null;
      }>(
        `SELECT id, status::text AS status, technician_id
         FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status === 'closed' || row.status === 'cancelled') {
        throw new AppError('ใบงานนี้ปิดหรือยกเลิกแล้ว');
      }
      if (row.technician_id !== null && Number(row.technician_id) !== actorUser.id) {
        throw new AppError('งานนี้มีช่างผู้รับผิดชอบแล้ว');
      }

      const nextStatus: TicketStatus = row.status === 'waiting' ? 'accepted' : row.status;
      await client.query(
        `UPDATE tickets
         SET technician_id = $2,
             technician_name = $3,
             technician_phone = $4,
             accepted_at = COALESCE(accepted_at, now()),
             status = $5::ticket_status,
             updated_at = now()
         WHERE id = $1`,
        [row.id, actorUser.id, actorUser.fullName, actorUser.phone, nextStatus]
      );

      if (row.status !== nextStatus) {
        await client.query(
          `INSERT INTO ticket_status_history (
             ticket_id, from_status, to_status, changed_by, changed_by_name, changed_at, note
           )
           VALUES ($1, $2::ticket_status, $3::ticket_status, $4, $5, now(), $6)`,
          [row.id, row.status, nextStatus, actorUser.id, actorUser.fullName, `รับงานโดย ${actorUser.fullName}`]
        );
      }

      await audit(client, actorUser, 'ticket.accept', 'ticket', ticketNo, { status: nextStatus });
      return { status: nextStatus };
    });

    return {
      ok: true as const,
      technicianId: String(actorUser.id),
      technicianName: actorUser.fullName,
      technicianPhone: actorUser.phone ?? undefined,
      status: result.status,
      acceptedAt: formatBuddhistFull(new Date()) ?? undefined,
    };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'รับงานไม่สำเร็จ') };
  }
}

export async function assignTicket(user: McUser | null, ticketNo: string, technicianId: string, urgency: string) {
  try {
    const actor = requireActor(user, ['supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const techId = Number(technicianId);
    if (!technicianId || !Number.isInteger(techId)) {
      return { ok: false as const, error: 'กรุณาเลือกช่างผู้รับผิดชอบ' };
    }
    const urgencyKey = URGENCY_FROM_THAI[(urgency ?? '').trim() || 'normal'];
    if (!urgencyKey) return { ok: false as const, error: 'ระดับความเร่งด่วนไม่ถูกต้อง' };

    const result = await withTransaction(async (client) => {
      const ticketRes = await client.query<{ id: number; status: TicketStatus }>(
        `SELECT id, status::text AS status FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status === 'closed' || row.status === 'cancelled') {
        throw new AppError('ใบงานนี้ปิดหรือยกเลิกแล้ว');
      }

      const techRes = await client.query<{ id: number; full_name: string; phone: string | null }>(
        `SELECT id, full_name, phone FROM users
         WHERE id = $1 AND is_technician AND account_status = 'active'
         LIMIT 1`,
        [techId]
      );
      if (techRes.rowCount === 0) throw new AppError('ไม่พบช่างผู้รับผิดชอบ');
      const tech = techRes.rows[0];

      const nextStatus: TicketStatus = row.status === 'waiting' ? 'accepted' : row.status;
      await client.query(
        `UPDATE tickets
         SET technician_id = $2,
             technician_name = $3,
             technician_phone = $4,
             urgency = $5::urgency_level,
             status = $6::ticket_status,
             accepted_at = CASE WHEN $6::ticket_status = 'accepted' THEN COALESCE(accepted_at, now()) ELSE accepted_at END,
             updated_at = now()
         WHERE id = $1`,
        [row.id, tech.id, tech.full_name, tech.phone, urgencyKey, nextStatus]
      );

      if (row.status !== nextStatus) {
        await client.query(
          `INSERT INTO ticket_status_history (
             ticket_id, from_status, to_status, changed_by, changed_by_name, changed_at, note
           )
           VALUES ($1, $2::ticket_status, $3::ticket_status, $4, $5, now(), $6)`,
          [row.id, row.status, nextStatus, actorUser.id, actorUser.fullName, `มอบหมายงานให้ ${tech.full_name}`]
        );
      }

      await audit(client, actorUser, 'ticket.assign', 'ticket', ticketNo, {
        technicianId: tech.id,
        urgency: urgencyKey,
        status: nextStatus,
      });
      return {
        status: nextStatus,
        technicianId: String(tech.id),
        technicianName: tech.full_name,
        technicianPhone: tech.phone ?? undefined,
      };
    });

    return {
      ok: true as const,
      ...result,
      urgency: URGENCY_TO_THAI[urgencyKey],
    };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'มอบหมายงานไม่สำเร็จ') };
  }
}

export async function cancelTicket(user: McUser | null, ticketNo: string, reason: string) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const trimmed = (reason ?? '').trim();
    if (!trimmed) return { ok: false as const, error: 'กรุณาระบุเหตุผลการยกเลิก' };

    await withTransaction(async (client) => {
      const ticketRes = await client.query<{ id: number; status: TicketStatus }>(
        `SELECT id, status::text AS status FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status === 'closed' || row.status === 'cancelled') {
        throw new AppError('ใบงานนี้ปิดหรือยกเลิกแล้ว');
      }

      await client.query(
        `UPDATE tickets
         SET status = 'cancelled', queue_no = NULL, updated_at = now()
         WHERE id = $1`,
        [row.id]
      );
      await client.query(
        `INSERT INTO ticket_status_history (
           ticket_id, from_status, to_status, changed_by, changed_by_name, changed_at, note
         )
         VALUES ($1, $2::ticket_status, 'cancelled', $3, $4, now(), $5)`,
        [row.id, row.status, actorUser.id, actorUser.fullName, trimmed]
      );
      await audit(client, actorUser, 'ticket.cancel', 'ticket', ticketNo, {
        from: row.status,
        reason: trimmed,
      });
    });

    return { ok: true as const, status: 'cancelled' as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'ยกเลิกใบงานไม่สำเร็จ') };
  }
}


export async function saveTicketExpenses(user: McUser | null, ticketNo: string, items: TicketExpenseInput[]) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const cleanItems = Array.isArray(items) ? items : [];
    const totals: Record<TicketExpenseType, number> = { labor: 0, external: 0, travel: 0, other: 0 };
    for (const item of cleanItems) {
      const amount = Number(item.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        return { ok: false as const, error: 'จำนวนเงินไม่ถูกต้อง' };
      }
      if (!(item.type in totals)) {
        return { ok: false as const, error: 'ประเภทค่าใช้จ่ายไม่ถูกต้อง' };
      }
      totals[item.type] += amount;
    }
    const total = totals.labor + totals.external + totals.travel + totals.other;
    let savedExtraCost = total;

    await withTransaction(async (client) => {
      const ticketRes = await client.query<{
        id: number;
        status: TicketStatus;
        vendor_cost: string | number;
      }>(
        `SELECT id, status::text AS status, vendor_cost FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status === 'closed' || row.status === 'cancelled') {
        throw new AppError('ใบงานนี้ปิดหรือยกเลิกแล้ว');
      }

      const vendorCost = Number(row.vendor_cost ?? 0);
      const totalIncludingVendor = total + vendorCost;
      savedExtraCost = totalIncludingVendor;

      await client.query(
        `UPDATE tickets
         SET labor_cost = $2,
             external_service_cost = $3,
             travel_cost = $4,
             extra_cost = $5,
             updated_at = now()
         WHERE id = $1`,
        [row.id, totals.labor, totals.external, totals.travel, totalIncludingVendor]
      );
      await audit(client, actorUser, 'ticket.expenses', 'ticket', ticketNo, {
        items: cleanItems.map((item) => ({
          type: item.type,
          detail: (item.detail ?? '').trim(),
          amount: Number(item.amount),
        })),
        totals,
        vendorCost,
        extraCost: totalIncludingVendor,
      });
    });

    return {
      ok: true as const,
      laborCost: totals.labor,
      externalServiceCost: totals.external,
      travelCost: totals.travel,
      extraCost: savedExtraCost,
    };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกค่าใช้จ่ายไม่สำเร็จ') };
  }
}

export async function addRepairDetailLog(user: McUser | null, ticketNo: string, detail: string) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const trimmed = (detail ?? '').trim();
    if (!trimmed) return { ok: false as const, error: 'กรุณาระบุรายละเอียดการซ่อม' };

    const log = await withTransaction(async (client) => {
      const ticketRes = await client.query<{ id: number; status: TicketStatus }>(
        `SELECT id, status::text AS status FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status === 'closed' || row.status === 'cancelled') {
        throw new AppError('ใบงานนี้ปิดหรือยกเลิกแล้ว');
      }

      const inserted = await client.query<{ id: number; logged_at: Date }>(
        `INSERT INTO ticket_repair_logs (ticket_id, by_user_id, by_name, detail)
         VALUES ($1, $2, $3, $4)
         RETURNING id, logged_at`,
        [row.id, actorUser.id, actorUser.fullName, trimmed]
      );
      await client.query(`UPDATE tickets SET updated_at = now() WHERE id = $1`, [row.id]);
      await audit(client, actorUser, 'ticket.repair_log', 'ticket', ticketNo, { detail: trimmed });
      return {
        id: String(inserted.rows[0].id),
        by: actorUser.fullName,
        at: formatBuddhistFull(inserted.rows[0].logged_at) ?? '',
        detail: trimmed,
      };
    });

    return { ok: true as const, log };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกรายละเอียดการซ่อมไม่สำเร็จ') };
  }
}

export async function saveRepairTeam(user: McUser | null, ticketNo: string, workingWith: string, serviceReceiver: string) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const working = (workingWith ?? '').trim();
    const receiver = (serviceReceiver ?? '').trim();

    await withTransaction(async (client) => {
      const ticketRes = await client.query<{ id: number; status: TicketStatus }>(
        `SELECT id, status::text AS status FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status === 'closed' || row.status === 'cancelled') {
        throw new AppError('ใบงานนี้ปิดหรือยกเลิกแล้ว');
      }

      await client.query(
        `UPDATE tickets
         SET working_with = $2, service_receiver = $3, updated_at = now()
         WHERE id = $1`,
        [row.id, working || null, receiver || null]
      );
      await audit(client, actorUser, 'ticket.repair_team', 'ticket', ticketNo, {
        workingWith: working || null,
        serviceReceiver: receiver || null,
      });
    });

    return {
      ok: true as const,
      workingWith: working || undefined,
      serviceReceiver: receiver || undefined,
    };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกผู้ร่วมงานไม่สำเร็จ') };
  }
}


export async function saveVendorDetails(user: McUser | null, ticketNo: string, payload: VendorDetailsPayload) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const vendorName = (payload.vendorName ?? '').trim();
    if (!vendorName) return { ok: false as const, error: 'กรุณาระบุชื่อผู้รับเหมา' };

    const cost = Number(payload.cost ?? 0);
    if (!Number.isFinite(cost) || cost < 0) {
      return { ok: false as const, error: 'ค่าบริการผู้รับเหมาไม่ถูกต้อง' };
    }

    const appointmentRaw = (payload.appointmentAt ?? '').trim();
    const appointmentAt = appointmentRaw ? parseLocalDateTime(appointmentRaw) : null;
    const vendorPhone = (payload.vendorPhone ?? '').trim();
    const quoteNo = (payload.quoteNo ?? '').trim();
    const note = (payload.note ?? '').trim();

    const result = await withTransaction(async (client) => {
      const ticketRes = await client.query<{ id: number; status: TicketStatus }>(
        `SELECT id, status::text AS status FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status === 'closed' || row.status === 'cancelled') {
        throw new AppError('ใบงานนี้ปิดหรือยกเลิกแล้ว');
      }

      await client.query(
        `UPDATE tickets
         SET vendor_name = $2,
             vendor_phone = NULLIF($3, ''),
             vendor_appointment_at = $4,
             vendor_quote_no = NULLIF($5, ''),
             vendor_cost = $6,
             vendor_note = NULLIF($7, ''),
             extra_cost = labor_cost + external_service_cost + travel_cost + $6
               + GREATEST(extra_cost - labor_cost - external_service_cost - travel_cost - vendor_cost, 0),
             updated_at = now()
         WHERE id = $1`,
        [row.id, vendorName, vendorPhone, appointmentAt, quoteNo, cost, note]
      );

      await audit(client, actorUser, 'ticket.vendor_details', 'ticket', ticketNo, {
        vendorName,
        vendorPhone: vendorPhone || null,
        appointmentAt: appointmentAt ? appointmentAt.toISOString() : null,
        quoteNo: quoteNo || null,
        cost,
        note: note || null,
      });
    });

    void result;
    return {
      ok: true as const,
      vendorName,
      vendorPhone: vendorPhone || undefined,
      vendorAppointmentAt: appointmentAt ? (formatBuddhistFull(appointmentAt) ?? undefined) : undefined,
      vendorQuoteNo: quoteNo || undefined,
      vendorCost: cost,
      vendorNote: note || undefined,
    };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกข้อมูลผู้รับเหมาไม่สำเร็จ') };
  }
}


export async function saveReplacementDetails(user: McUser | null, ticketNo: string, payload: ReplacementDetailsPayload) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const reason = (payload.reason ?? '').trim();
    if (!reason) return { ok: false as const, error: 'กรุณาระบุสาเหตุที่ซ่อมไม่ได้' };

    const budget = Number(payload.budget ?? 0);
    if (!Number.isFinite(budget) || budget < 0) {
      return { ok: false as const, error: 'งบประมาณไม่ถูกต้อง' };
    }

    const items = (payload.items ?? '').trim();
    const approver = (payload.approver ?? '').trim();

    await withTransaction(async (client) => {
      const ticketRes = await client.query<{ id: number; status: TicketStatus }>(
        `SELECT id, status::text AS status FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status !== 'need_replace') {
        throw new AppError('บันทึกรายละเอียดต้องเปลี่ยนใหม่ได้เฉพาะสถานะ "ต้องเปลี่ยนใหม่" เท่านั้น');
      }

      await client.query(
        `UPDATE tickets
         SET replacement_reason = $2,
             replacement_items = NULLIF($3, ''),
             replacement_budget = $4,
             replacement_approver = NULLIF($5, ''),
             repair_result = 'ต้องเปลี่ยนใหม่',
             updated_at = now()
         WHERE id = $1`,
        [row.id, reason, items, budget, approver]
      );

      await audit(client, actorUser, 'ticket.replacement_details', 'ticket', ticketNo, {
        reason,
        items: items || null,
        budget,
        approver: approver || null,
      });
    });

    return {
      ok: true as const,
      replacementReason: reason,
      replacementItems: items || undefined,
      replacementBudget: budget,
      replacementApprover: approver || undefined,
    };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกรายละเอียดต้องเปลี่ยนใหม่ไม่สำเร็จ') };
  }
}

export async function submitRepairToReporter(user: McUser | null, ticketNo: string, formData?: FormData) {
  try {
    const actor = requireActor(user, ['technician', 'supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const photoFiles = formData ? formFiles(formData, 'photos') : [];
    for (const file of photoFiles) validateImageFile(file);

    const addedPhotos: TicketPhoto[] = [];

    await withTransaction(async (client) => {
      const ticketRes = await client.query<{
        id: number;
        status: TicketStatus;
        reporter_id: number | null;
        repair_result: string | null;
      }>(
        `SELECT id, status::text AS status, reporter_id, repair_result
         FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status === 'closed' || row.status === 'cancelled') {
        throw new AppError('ใบงานนี้ปิดหรือยกเลิกแล้ว');
      }
      if (row.status !== 'done' && row.status !== 'need_replace') {
        throw new AppError('กรุณาบันทึกผลการซ่อมเป็น "ซ่อมเสร็จ" หรือ "ต้องเปลี่ยนใหม่" ก่อนส่งตรวจรับ');
      }

      const existingPhotoRes = await client.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count
         FROM ticket_attachments
         WHERE ticket_id = $1 AND attachment_type = 'closing_photo'`,
        [row.id]
      );
      const existingClosingCount = Number(existingPhotoRes.rows[0]?.count ?? 0);
      if (existingClosingCount + photoFiles.length === 0) {
        throw new AppError('กรุณาแนบรูปหลังซ่อมอย่างน้อย 1 รูปก่อนส่งตรวจรับ');
      }

      const repairResult =
        row.repair_result ?? (row.status === 'need_replace' ? 'ต้องเปลี่ยนใหม่' : 'ซ่อมสำเร็จ');

      await client.query(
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
        [row.id, repairResult]
      );
      await client.query(
        `INSERT INTO ticket_status_history (
           ticket_id, from_status, to_status, changed_by, changed_by_name, changed_at, note
         )
         VALUES ($1, $2::ticket_status, 'waiting_inspect', $3, $4, now(), $5)`,
        [row.id, row.status, actorUser.id, actorUser.fullName, 'ส่งงานให้ผู้แจ้งตรวจรับ']
      );
      await client.query(
        `INSERT INTO notifications (user_id, title, message, type, ref_type, ref_id)
         VALUES ($1, 'งานซ่อมพร้อมตรวจรับ', $2, 'ticket_status', 'ticket', $3)`,
        [row.reporter_id, `${ticketNo} · รอตรวจรับ`, row.id]
      );

      if (photoFiles.length > 0) {
        const orderRes = await client.query<{ next_order: number }>(
          `SELECT COALESCE(MAX(sort_order) + 1, 0)::int AS next_order
           FROM ticket_attachments
           WHERE ticket_id = $1 AND attachment_type = 'closing_photo'`,
          [row.id]
        );
        const startOrder = Number(orderRes.rows[0]?.next_order ?? 0);
        for (let i = 0; i < photoFiles.length; i += 1) {
          const saved = await saveImageFile(photoFiles[i], `tickets/${ticketNo}`);
          const insertedPhoto = await client.query<{ id: number }>(
            `INSERT INTO ticket_attachments (
               ticket_id, attachment_type, file_path, file_name, mime_type, size_bytes,
               captured_at, uploaded_by, sort_order
             )
             VALUES ($1, 'closing_photo', $2, $3, $4, $5, $6, $7, $8)
             RETURNING id`,
            [
              row.id,
              saved.filePath,
              saved.fileName,
              saved.mimeType,
              saved.sizeBytes,
              saved.capturedAt,
              actorUser.id,
              startOrder + i,
            ]
          );
          addedPhotos.push({
            id: String(insertedPhoto.rows[0].id),
            type: 'closing_photo',
            url: saved.filePath,
            fileName: saved.fileName,
          });
        }
      }

      await audit(client, actorUser, 'ticket.submit_to_reporter', 'ticket', ticketNo, {
        from: row.status,
        to: 'waiting_inspect',
        attachmentCount: photoFiles.length,
        totalClosingPhotos: existingClosingCount + photoFiles.length,
      });
    });

    return { ok: true as const, status: 'waiting_inspect' as const, photos: addedPhotos };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'ส่งงานให้ผู้แจ้งไม่สำเร็จ') };
  }
}

export async function submitReporterInspection(user: McUser | null, ticketNo: string, formData: FormData) {
  try {
    const actor = requireActor(user);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const resultRaw = formString(formData, 'result');
    if (resultRaw !== 'accepted' && resultRaw !== 'rejected') {
      return { ok: false as const, error: 'กรุณาเลือกผลการตรวจรับ' };
    }
    const inspectionResult = resultRaw;
    const note = formString(formData, 'note');
    if (inspectionResult === 'rejected' && !note) {
      return { ok: false as const, error: 'กรุณาระบุเหตุผลที่ตรวจรับไม่ผ่าน' };
    }

    const signatureFile = formFile(formData, 'signature');
    if (!signatureFile) {
      return { ok: false as const, error: 'กรุณาลงลายเซ็นผู้แจ้งก่อนยืนยันผลตรวจรับ' };
    }
    validateImageFile(signatureFile);

    const signerNameInput = formString(formData, 'signerName');
    const signerName = signerNameInput || actorUser.fullName;

    const inspection = await withTransaction(async (client) => {
      const ticketRes = await client.query<{
        id: number;
        ticket_no: string;
        status: TicketStatus;
        reporter_id: number | null;
        technician_id: number | null;
        reporter_name: string;
      }>(
        `SELECT id, ticket_no, status::text AS status, reporter_id, technician_id, reporter_name
         FROM tickets WHERE ticket_no = $1 FOR UPDATE`,
        [ticketNo]
      );
      if (ticketRes.rowCount === 0) throw new AppError('ไม่พบใบแจ้งซ่อม');
      const row = ticketRes.rows[0];
      if (row.status !== 'waiting_inspect') {
        throw new AppError('ตรวจรับได้เฉพาะใบงานสถานะ "รอตรวจรับ" เท่านั้น');
      }

      const isReporter = row.reporter_id !== null && Number(row.reporter_id) === actorUser.id;
      const isStaff = actorUser.roles.technician || actorUser.roles.supervisor || actorUser.roles.admin;
      if (!isReporter && !isStaff) {
        throw new AppError('เฉพาะผู้แจ้งหรือช่าง/ผู้ดูแลระบบเท่านั้นที่ลงนามตรวจรับได้');
      }

      const savedSignature = await saveImageFile(signatureFile, `tickets/${ticketNo}/inspection`);
      const nextStatus: TicketStatus = inspectionResult === 'accepted' ? 'closed' : 'repairing';
      const historyNote =
        inspectionResult === 'accepted'
          ? `ผู้แจ้งตรวจรับและลงลายเซ็น: ${signerName}`
          : `ตรวจรับไม่ผ่าน: ${note}`;

      if (nextStatus === 'closed') {
        await client.query(
          `UPDATE tickets
           SET status = 'closed',
               inspection_result = 'accepted',
               inspection_note = NULLIF($2, ''),
               reporter_signature_url = $3,
               reporter_signature_name = $4,
               reporter_signed_at = now(),
               inspected_by = $5,
               inspected_at = now(),
               closed_at = now(),
               closer_id = COALESCE(closer_id, $5),
               closer_name = COALESCE(closer_name, $6),
               queue_no = NULL,
               updated_at = now()
           WHERE id = $1`,
          [row.id, note, savedSignature.filePath, signerName, actorUser.id, actorUser.fullName]
        );
      } else {
        await client.query(
          `UPDATE tickets
           SET status = 'repairing',
               inspection_result = 'rejected',
               inspection_note = NULLIF($2, ''),
               reporter_signature_url = $3,
               reporter_signature_name = $4,
               reporter_signed_at = now(),
               inspected_by = $5,
               inspected_at = now(),
               updated_at = now()
           WHERE id = $1`,
          [row.id, note, savedSignature.filePath, signerName, actorUser.id]
        );
      }

      await client.query(
        `INSERT INTO ticket_status_history (
           ticket_id, from_status, to_status, changed_by, changed_by_name, changed_at, note
         )
         VALUES ($1, 'waiting_inspect', $2::ticket_status, $3, $4, now(), $5)`,
        [row.id, nextStatus, actorUser.id, actorUser.fullName, historyNote]
      );

      await client.query(
        `INSERT INTO notifications (user_id, title, message, type, ref_type, ref_id)
         VALUES ($1, $2, $3, 'ticket_inspection', 'ticket', $4)`,
        [
          row.technician_id,
          inspectionResult === 'accepted' ? 'ผู้แจ้งตรวจรับงานแล้ว' : 'ผู้แจ้งไม่ผ่านการตรวจรับ',
          `${row.ticket_no} · ${inspectionResult === 'accepted' ? 'ปิดงานเรียบร้อย' : note}`,
          row.id,
        ]
      );

      await audit(client, actorUser, 'ticket.reporter_inspection', 'ticket', ticketNo, {
        result: inspectionResult,
        signerName,
        note: note || null,
        signaturePath: savedSignature.filePath,
      });

      return {
        status: nextStatus,
        signatureUrl: savedSignature.filePath,
        signerName,
        signedAt: formatBuddhistFull(new Date()) ?? undefined,
        inspectionResult,
        inspectionNote: note || undefined,
      };
    });

    return { ok: true as const, ...inspection };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกผลตรวจรับไม่สำเร็จ') };
  }
}

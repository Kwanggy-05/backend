import type {
  CancelRequestItem,
  RepairLog,
  RepairTicket,
  TicketCancelRequest,
  TicketPhoto,
} from './types';
import type {
  AttachmentRow,
  CancelRequestListRow,
  CancelRequestRow,
  RepairLogRow,
  StatusHistoryRow,
  TicketRow,
} from './repository';

import {
  formatBuddhistFull,
  formatBuddhistShort,
  formatDurationText,
} from '../../shared/format';
import { computeTicketDurationSteps } from './durationSteps';
import { urgencyInThai } from './labels';
import { isOverdue, needsAttention } from './sla';

export function toRepairLog(row: RepairLogRow): RepairLog {
  return {
    id: row.id,
    by: row.by_name,
    at: formatBuddhistFull(row.logged_at) ?? '',
    detail: row.detail,
  };
}

export function toPhoto(row: AttachmentRow): TicketPhoto {
  return {
    id: row.id,
    type: row.attachment_type,
    url: row.file_path,
    fileName: row.file_name ?? undefined,
  };
}

export function toCancelRequest(row: CancelRequestRow): TicketCancelRequest {
  return {
    id: row.id,
    status: row.status,
    reason: row.reason,
    previousStatus: row.previous_status,
    requestedById: row.requested_by ?? undefined,
    requestedByName: row.requested_by_name,
    requestedAt: formatBuddhistFull(row.requested_at) ?? '',
    reviewedByName: row.reviewed_by_name ?? undefined,
    reviewedAt: row.reviewed_at ? (formatBuddhistFull(row.reviewed_at) ?? undefined) : undefined,
  };
}

export function toCancelRequestItem(row: CancelRequestListRow): CancelRequestItem {
  return {
    ...toCancelRequest(row),
    ticketNo: row.ticket_no,
    ticketIssue: row.ticket_issue,
    ticketStatus: row.ticket_status,
    ticketCategory: row.ticket_category ?? '-',
    ticketLocation: row.ticket_location ?? '',
    reporterName: row.reporter_name,
    technicianName: row.technician_name ?? '-',
  };
}

export function toTicket(
  row: TicketRow,
  logs: RepairLog[] | undefined,
  photos: TicketPhoto[],
  cancelRequests: TicketCancelRequest[] = [],
  history: StatusHistoryRow[] = []
): RepairTicket {
  const { steps: durationSteps, totalSeconds: totalDurationSeconds } =
    computeTicketDurationSteps({
      status: row.status,
      createdAt: row.created_at,
      acceptedAt: row.accepted_at,
      closedAt: row.closed_at,
      history: history.map((entry) => ({
        fromStatus: entry.from_status,
        toStatus: entry.to_status,
        at: entry.changed_at,
      })),
    });
  // The duration_hours column is never written, so the hours come from the real times.
  const durationHours = Math.round(totalDurationSeconds / 36) / 100;
  const timing = {
    status: row.status,
    durationHours,
    critical: row.critical,
    urgency: urgencyInThai(row.urgency),
  };
  return {
    id: row.ticket_no,
    queueNo: row.queue_no,
    createdAt: formatBuddhistFull(row.created_at) ?? '',
    createdShort: formatBuddhistShort(row.created_at) ?? '',
    reporterId: row.reporter_id ?? undefined,
    reporterName: row.reporter_name,
    reporterDept: row.reporter_dept ?? '',
    technicianName: row.technician_name ?? '-',
    technicianId: row.technician_id ?? undefined,
    closerName: row.closer_name ?? undefined,
    reporterPhone: row.reporter_phone ?? undefined,
    technicianPhone: row.technician_phone ?? undefined,
    deviceName: row.device_name ?? undefined,
    zone: row.zone_name ?? undefined,
    assetCode: row.asset_code ?? undefined,
    breakdownGroup: row.breakdown_group ?? undefined,
    urgency: urgencyInThai(row.urgency),
    workingWith: row.working_with ?? undefined,
    serviceReceiver: row.service_receiver ?? undefined,
    repairLogs: logs,
    photos,
    section: (row.section_name ?? '-') as RepairTicket['section'],
    category: (row.category_name ?? '-') as RepairTicket['category'],
    categoryId: row.category_id ?? undefined,
    sectionId: row.section_id ?? undefined,
    zoneId: row.zone_id ?? undefined,
    assetId: row.asset_id ?? undefined,
    categoryShort: row.category_short ?? '',
    issue: row.issue,
    location: row.location ?? '',
    durationText: formatDurationText(durationHours),
    durationHours,
    durationSteps,
    totalDurationSeconds,
    overdue: isOverdue(timing),
    needsAttention: needsAttention(timing),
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
    cancelRequests,
  };
}

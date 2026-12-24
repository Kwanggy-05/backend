// What can be done with a repair ticket, by whom, and what has to be true first.
// Every function stops with an AppError when the action is not allowed.
import type { PoolClient } from 'pg';
import type { McUser } from '../../types';
import type {
  RepairLog,
  RepairTicket,
  TicketExpenseInput,
  TicketExpenseType,
  TicketFormOptions,
  TicketPhoto,
  TicketStatus,
  ReplacementDetailsPayload,
  UpdateTicketDetailsPayload,
  VendorDetailsPayload,
} from './types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { REPAIR_STAFF, requireRole } from '../../shared/auth-guard';
import { nextTicketNo } from '../../shared/doc-number';
import { AppError } from '../../shared/errors';
import { formatBuddhistFull, parseLocalDateTime } from '../../shared/format';
import {
  amount,
  optionalId,
  requiredId,
  text,
  textOrNull,
  type Loose,
} from '../../shared/input';
import { saveImageFile, validateImageFile } from '../../shared/uploads';
import { insertNotification } from '../notifications/repository';
import { resolveEntry } from '../master-data/service';
import { categoryShort, parseUrgency, urgencyInThai } from './labels';
import { toPhoto, toRepairLog, toTicket } from './mapper';
import * as repo from './repository';
import {
  assertCanMove,
  assertOpen,
  parseStatus,
  repairResultOf,
  statusLabel,
  statusOnceTaken,
} from './workflow';

// ---------------------------------------------------------------- reading

export async function getTickets(): Promise<RepairTicket[]> {
  const [tickets, logs, attachments] = await Promise.all([
    repo.listTickets(pool),
    repo.listRepairLogs(pool),
    repo.listAttachments(pool),
  ]);
  const logsByTicket = Map.groupBy(logs, (log) => log.ticket_id);
  const photosByTicket = Map.groupBy(attachments, (photo) => photo.ticket_id);

  return tickets.map((row) =>
    toTicket(
      row,
      logsByTicket.get(row.id)?.map(toRepairLog),
      (photosByTicket.get(row.id) ?? []).map(toPhoto)
    )
  );
}

export async function getTicketFormOptions(user: McUser | null): Promise<TicketFormOptions> {
  if (!user) return { categories: [], zones: [], sections: [], assets: [], technicians: [] };

  const [categories, zones, sections, assets, technicians] = await Promise.all([
    repo.listMasterOptions(pool, 'job_category'),
    repo.listMasterOptions(pool, 'zone'),
    repo.listMasterOptions(pool, 'section'),
    repo.listAssetOptions(pool),
    repo.listTechnicians(pool),
  ]);
  return {
    categories,
    zones,
    sections,
    assets,
    technicians: technicians.map((t) => ({ id: t.id, name: t.full_name, phone: t.phone ?? undefined })),
  };
}

// ---------------------------------------------------------------- shared steps

/** Runs a change on one ticket while nobody else can touch it. All of it is saved, or none. */
function changeTicket<T>(
  ticketNo: string,
  change: (client: PoolClient, ticket: repo.LockedTicket) => Promise<T>
) {
  return withTransaction(async (client) => {
    const ticket = await repo.lockTicket(client, ticketNo);
    if (!ticket) throw new AppError('ไม่พบใบแจ้งซ่อม');
    return change(client, ticket);
  });
}

/** The same, for changes that make no sense once the ticket is closed or cancelled. */
function changeOpenTicket<T>(ticketNo: string, change: Parameters<typeof changeTicket<T>>[1]) {
  return changeTicket(ticketNo, (client, ticket) => {
    assertOpen(ticket.status);
    return change(client, ticket);
  });
}

async function findCategory(client: PoolClient, id: number) {
  const category = await repo.findMasterOption(client, 'job_category', id);
  if (!category) throw new AppError('ไม่พบประเภทงานที่เลือก');
  return category;
}

async function checkZone(client: PoolClient, id: number | null) {
  if (id !== null && !(await repo.findMasterOption(client, 'zone', id))) {
    throw new AppError('ไม่พบโซนที่เลือก');
  }
}

async function findAsset(client: PoolClient, id: number | null) {
  if (id === null) return null;
  const asset = await repo.findAsset(client, id);
  if (!asset) throw new AppError('ไม่พบอุปกรณ์ที่เลือก');
  return asset;
}

/** The reporter's own section, or else the first one in the list. */
const sectionOf = async (client: PoolClient, reporter: McUser) =>
  reporter.sectionId ?? (await repo.listMasterOptions(client, 'section'))[0]?.id ?? null;

// ---------------------------------------------------------------- reporting a problem

export type NewTicketInput = {
  categoryId: string;
  issue: string;
  location: string;
  deviceName: string;
  urgency: string;
  zoneId: string;
  zoneName: string;
  assetId: string;
  photos: File[];
};

export async function createTicket(user: McUser | null, input: NewTicketInput) {
  const reporter = requireRole(user, ['reporter', ...REPAIR_STAFF]);

  const categoryId = requiredId(input.categoryId, 'กรุณาเลือกประเภทงาน');
  const issue = text(input.issue);
  if (!issue) throw new AppError('กรุณาระบุปัญหาที่พบ');
  const urgency = parseUrgency(input.urgency);
  const zoneId = optionalId(input.zoneId, 'โซนไม่ถูกต้อง');
  const assetId = optionalId(input.assetId, 'อุปกรณ์ไม่ถูกต้อง');
  if (input.photos.length === 0) throw new AppError('กรุณาแนบรูปงานที่แจ้งซ่อมอย่างน้อย 1 รูป');
  if (input.photos.length > 4) throw new AppError('แนบรูปงานได้สูงสุด 4 รูป');
  input.photos.forEach(validateImageFile);

  const ticketNo = await withTransaction(async (client) => {
    const category = await findCategory(client, categoryId);
    const zone = await resolveEntry(
      client,
      'zone',
      { id: zoneId, name: input.zoneName },
      'ไม่พบโซนที่เลือก'
    );
    const asset = await findAsset(client, assetId);
    const sectionId = await sectionOf(client, reporter);

    const no = await nextTicketNo(client);
    const ticketId = await repo.insertTicket(client, {
      ticketNo: no,
      queueNo: await repo.nextQueueNo(client),
      reporter,
      sectionId,
      categoryId: category.id,
      categoryShort: categoryShort(category),
      issue,
      deviceName: textOrNull(input.deviceName) ?? asset?.name ?? null,
      location: textOrNull(input.location),
      zoneId: zone?.id ?? null,
      assetId: asset?.id ?? null,
      assetCode: asset?.code ?? null,
      urgency,
    });
    await repo.insertHistory(client, {
      ticketId,
      from: null,
      to: 'waiting',
      by: reporter,
      note: 'สร้างใบแจ้งซ่อม',
    });
    for (const [sortOrder, file] of input.photos.entries()) {
      const image = await saveImageFile(file, `tickets/${no}`);
      await repo.insertAttachment(client, {
        ticketId,
        type: 'reporter_photo',
        image,
        uploadedBy: reporter.id,
        sortOrder,
      });
    }
    await insertNotification(client, {
      userId: null,
      title: 'ใบแจ้งซ่อมใหม่',
      message: `${no} · ${issue}`,
      type: 'ticket_created',
      refType: 'ticket',
      refId: ticketId,
    });
    await audit(client, reporter, 'ticket.create', 'ticket', no, {
      categoryId: category.id,
      urgency,
      sectionId,
      zoneId: zone?.id ?? null,
      assetId: asset?.id ?? null,
      attachmentCount: input.photos.length,
    });
    return no;
  });

  return { ticketNo };
}

/** Creates the ticket for a maintenance plan, as part of the caller's transaction. */
export async function createTicketForPlan(
  client: PoolClient,
  reporter: McUser,
  plan: {
    planId: string;
    issue: string;
    asset: { id: string; code: string; name: string };
    location: string | null;
    zoneId: string | null;
  }
) {
  const category = await repo.findPmCategory(client);
  if (!category) throw new AppError('ไม่พบประเภทงานสำหรับใบงาน PM');

  const ticketNo = await nextTicketNo(client);
  const ticketId = await repo.insertTicket(client, {
    ticketNo,
    queueNo: await repo.nextQueueNo(client),
    reporter,
    sectionId: await sectionOf(client, reporter),
    categoryId: category.id,
    categoryShort: categoryShort(category),
    issue: plan.issue,
    deviceName: plan.asset.name,
    location: plan.location,
    zoneId: plan.zoneId,
    assetId: plan.asset.id,
    assetCode: plan.asset.code,
    urgency: 'normal',
    pmPlanId: plan.planId,
  });
  await repo.insertHistory(client, {
    ticketId,
    from: null,
    to: 'waiting',
    by: reporter,
    note: `สร้างจากแผน PM #${plan.planId}`,
  });
  return ticketNo;
}

// ---------------------------------------------------------------- who does the work

export async function acceptTicket(user: McUser | null, ticketNo: string) {
  const actor = requireRole(user, REPAIR_STAFF);

  const status = await changeOpenTicket(ticketNo, async (client, ticket) => {
    if (ticket.technicianId !== null && ticket.technicianId !== actor.id) {
      throw new AppError('งานนี้มีช่างผู้รับผิดชอบแล้ว');
    }
    const next = statusOnceTaken(ticket.status);
    await repo.setTechnician(client, ticket.id, {
      technician: { id: actor.id, name: actor.fullName, phone: actor.phone },
      status: next,
      accepted: true,
    });
    if (next !== ticket.status) {
      await repo.insertHistory(client, {
        ticketId: ticket.id,
        from: ticket.status,
        to: next,
        by: actor,
        note: `รับงานโดย ${actor.fullName}`,
      });
    }
    await audit(client, actor, 'ticket.accept', 'ticket', ticketNo, { status: next });
    return next;
  });

  return {
    technicianId: String(actor.id),
    technicianName: actor.fullName,
    technicianPhone: actor.phone ?? undefined,
    status,
    acceptedAt: formatBuddhistFull(new Date()) ?? undefined,
  };
}

export async function assignTicket(
  user: McUser | null,
  ticketNo: string,
  input: { technicianId?: unknown; urgency?: unknown }
) {
  const actor = requireRole(user, ['supervisor', 'admin']);
  const technicianId = requiredId(input.technicianId, 'กรุณาเลือกช่างผู้รับผิดชอบ');
  const urgency = parseUrgency(input.urgency);

  return changeOpenTicket(ticketNo, async (client, ticket) => {
    const technician = await repo.findTechnician(client, technicianId);
    if (!technician) throw new AppError('ไม่พบช่างผู้รับผิดชอบ');

    const next = statusOnceTaken(ticket.status);
    await repo.setTechnician(client, ticket.id, {
      technician: { id: technician.id, name: technician.full_name, phone: technician.phone },
      status: next,
      accepted: next === 'accepted',
      urgency,
    });
    if (next !== ticket.status) {
      await repo.insertHistory(client, {
        ticketId: ticket.id,
        from: ticket.status,
        to: next,
        by: actor,
        note: `มอบหมายงานให้ ${technician.full_name}`,
      });
    }
    await audit(client, actor, 'ticket.assign', 'ticket', ticketNo, {
      technicianId: technician.id,
      urgency,
      status: next,
    });
    return {
      status: next,
      technicianId: technician.id,
      technicianName: technician.full_name,
      technicianPhone: technician.phone ?? undefined,
      urgency: urgencyInThai(urgency),
    };
  });
}

// ---------------------------------------------------------------- doing the work

export async function updateTicketStatus(user: McUser | null, ticketNo: string, status: unknown) {
  const actor = requireRole(user, REPAIR_STAFF);
  const next = parseStatus(text(status));

  await changeTicket(ticketNo, async (client, ticket) => {
    if (ticket.status === next) return;
    assertCanMove(ticket.status, next);

    const repairResult = repairResultOf(next);
    await repo.setStatus(client, ticket.id, next, repairResult);
    await repo.insertHistory(client, {
      ticketId: ticket.id,
      from: ticket.status,
      to: next,
      by: actor,
      note: repairResult ? `บันทึกผลการซ่อม: ${repairResult}` : null,
    });
    await insertNotification(client, {
      userId: null,
      title: 'อัปเดตสถานะงาน',
      message: `${ticketNo} → ${statusLabel(next)}`,
      type: 'ticket_status',
      refType: 'ticket',
      refId: ticket.id,
    });
    await audit(client, actor, 'ticket.status_change', 'ticket', ticketNo, {
      from: ticket.status,
      to: next,
    });
  });
}

export async function updateTicketDetails(
  user: McUser | null,
  ticketNo: string,
  input: Loose<UpdateTicketDetailsPayload>
) {
  const actor = requireRole(user, ['technician', 'admin']);
  const issue = text(input.issue);
  if (!issue) throw new AppError('กรุณาระบุอาการที่พบ');
  const categoryId = requiredId(input.categoryId, 'กรุณาเลือกประเภทงาน');
  const urgency = parseUrgency(input.urgency);
  const zoneId = optionalId(input.zoneId, 'โซนไม่ถูกต้อง');
  const assetId = optionalId(input.assetId, 'อุปกรณ์ไม่ถูกต้อง');

  await changeTicket(ticketNo, async (client, ticket) => {
    await findCategory(client, categoryId);
    await checkZone(client, zoneId);
    const asset = await findAsset(client, assetId);
    const details = {
      categoryId,
      deviceName: textOrNull(input.deviceName),
      location: textOrNull(input.location),
      zoneId,
      assetId: asset?.id ?? null,
      assetCode: asset ? asset.code : textOrNull(input.assetCode),
      breakdownGroup: textOrNull(input.breakdownGroup),
      urgency,
    };
    await repo.setDetails(client, ticket.id, { ...details, issue });
    await audit(client, actor, 'ticket.edit', 'ticket', ticketNo, details);
  });
}

export async function addRepairDetailLog(
  user: McUser | null,
  ticketNo: string,
  detail: unknown
): Promise<{ log: RepairLog }> {
  const actor = requireRole(user, REPAIR_STAFF);
  const cleaned = text(detail);
  if (!cleaned) throw new AppError('กรุณาระบุรายละเอียดการซ่อม');

  const log = await changeOpenTicket(ticketNo, async (client, ticket) => {
    const row = await repo.insertRepairLog(client, ticket.id, actor, cleaned);
    await audit(client, actor, 'ticket.repair_log', 'ticket', ticketNo, { detail: cleaned });
    return toRepairLog(row);
  });
  return { log };
}

export async function saveRepairTeam(
  user: McUser | null,
  ticketNo: string,
  input: { workingWith?: unknown; serviceReceiver?: unknown }
) {
  const actor = requireRole(user, REPAIR_STAFF);
  const workingWith = textOrNull(input.workingWith);
  const serviceReceiver = textOrNull(input.serviceReceiver);

  await changeOpenTicket(ticketNo, async (client, ticket) => {
    await repo.setRepairTeam(client, ticket.id, workingWith, serviceReceiver);
    await audit(client, actor, 'ticket.repair_team', 'ticket', ticketNo, {
      workingWith,
      serviceReceiver,
    });
  });
  return {
    workingWith: workingWith ?? undefined,
    serviceReceiver: serviceReceiver ?? undefined,
  };
}

// ---------------------------------------------------------------- costs

export async function saveTicketExpenses(
  user: McUser | null,
  ticketNo: string,
  items: Loose<TicketExpenseInput>[]
) {
  const actor = requireRole(user, REPAIR_STAFF);

  const totals: Record<TicketExpenseType, number> = { labor: 0, external: 0, travel: 0, other: 0 };
  const cleaned = items.map((item) => {
    const value = amount(item.amount ?? NaN, 'จำนวนเงินไม่ถูกต้อง');
    const type = text(item.type) as TicketExpenseType;
    if (!Object.hasOwn(totals, type)) throw new AppError('ประเภทค่าใช้จ่ายไม่ถูกต้อง');
    totals[type] += value;
    return { type, detail: text(item.detail), amount: value };
  });

  const extraCost = await changeOpenTicket(ticketNo, async (client, ticket) => {
    const total =
      totals.labor + totals.external + totals.travel + totals.other + ticket.vendorCost;
    await repo.setExpenses(client, ticket.id, totals, total);
    await audit(client, actor, 'ticket.expenses', 'ticket', ticketNo, {
      items: cleaned,
      totals,
      vendorCost: ticket.vendorCost,
      extraCost: total,
    });
    return total;
  });
  return {
    laborCost: totals.labor,
    externalServiceCost: totals.external,
    travelCost: totals.travel,
    extraCost,
  };
}

export async function saveVendorDetails(
  user: McUser | null,
  ticketNo: string,
  input: Loose<VendorDetailsPayload>
) {
  const actor = requireRole(user, REPAIR_STAFF);
  const name = text(input.vendorName);
  if (!name) throw new AppError('กรุณาระบุชื่อผู้รับเหมา');
  const vendor = {
    name,
    cost: amount(input.cost, 'ค่าบริการผู้รับเหมาไม่ถูกต้อง'),
    phone: textOrNull(input.vendorPhone),
    appointmentAt: text(input.appointmentAt) ? parseLocalDateTime(text(input.appointmentAt)) : null,
    quoteNo: textOrNull(input.quoteNo),
    note: textOrNull(input.note),
  };

  await changeOpenTicket(ticketNo, async (client, ticket) => {
    await repo.setVendor(client, ticket.id, vendor);
    await audit(client, actor, 'ticket.vendor_details', 'ticket', ticketNo, {
      vendorName: vendor.name,
      vendorPhone: vendor.phone,
      appointmentAt: vendor.appointmentAt,
      quoteNo: vendor.quoteNo,
      cost: vendor.cost,
      note: vendor.note,
    });
  });
  return {
    vendorName: vendor.name,
    vendorPhone: vendor.phone ?? undefined,
    vendorAppointmentAt: formatBuddhistFull(vendor.appointmentAt) ?? undefined,
    vendorQuoteNo: vendor.quoteNo ?? undefined,
    vendorCost: vendor.cost,
    vendorNote: vendor.note ?? undefined,
  };
}

export async function saveReplacementDetails(
  user: McUser | null,
  ticketNo: string,
  input: Loose<ReplacementDetailsPayload>
) {
  const actor = requireRole(user, REPAIR_STAFF);
  const reason = text(input.reason);
  if (!reason) throw new AppError('กรุณาระบุสาเหตุที่ซ่อมไม่ได้');
  const replacement = {
    reason,
    budget: amount(input.budget, 'งบประมาณไม่ถูกต้อง'),
    items: textOrNull(input.items),
    approver: textOrNull(input.approver),
  };

  await changeTicket(ticketNo, async (client, ticket) => {
    if (ticket.status !== 'need_replace') {
      throw new AppError('บันทึกรายละเอียดต้องเปลี่ยนใหม่ได้เฉพาะสถานะ "ต้องเปลี่ยนใหม่" เท่านั้น');
    }
    await repo.setReplacement(client, ticket.id, replacement);
    await audit(client, actor, 'ticket.replacement_details', 'ticket', ticketNo, replacement);
  });
  return {
    replacementReason: replacement.reason,
    replacementItems: replacement.items ?? undefined,
    replacementBudget: replacement.budget,
    replacementApprover: replacement.approver ?? undefined,
  };
}

/**
 * Books issued parts on a ticket, as part of the caller's transaction. A ticket that was
 * waiting for parts goes back to repairing. Returns the status it ends up with.
 */
export async function recordIssuedParts(
  client: PoolClient,
  ticket: { id: string; status: TicketStatus },
  issued: { cost: number; by: McUser; note: string }
): Promise<TicketStatus> {
  await repo.addPartsCost(client, ticket.id, issued.cost);
  if (ticket.status !== 'waiting_parts') return ticket.status;

  await repo.resumeRepair(client, ticket.id);
  await repo.insertHistory(client, {
    ticketId: ticket.id,
    from: 'waiting_parts',
    to: 'repairing',
    by: issued.by,
    note: issued.note,
  });
  return 'repairing';
}

// ---------------------------------------------------------------- finishing

export async function submitRepairToReporter(user: McUser | null, ticketNo: string, photos: File[]) {
  const actor = requireRole(user, REPAIR_STAFF);
  photos.forEach(validateImageFile);

  const added = await changeOpenTicket(ticketNo, async (client, ticket) => {
    const repairResult = repairResultOf(ticket.status);
    if (!repairResult) {
      throw new AppError('กรุณาบันทึกผลการซ่อมเป็น "ซ่อมเสร็จ" หรือ "ต้องเปลี่ยนใหม่" ก่อนส่งตรวจรับ');
    }
    const earlier = await repo.countClosingPhotos(client, ticket.id);
    if (earlier.count + photos.length === 0) {
      throw new AppError('กรุณาแนบรูปหลังซ่อมอย่างน้อย 1 รูปก่อนส่งตรวจรับ');
    }

    await repo.setWaitingInspection(client, ticket.id, ticket.repairResult ?? repairResult);
    await repo.insertHistory(client, {
      ticketId: ticket.id,
      from: ticket.status,
      to: 'waiting_inspect',
      by: actor,
      note: 'ส่งงานให้ผู้แจ้งตรวจรับ',
    });
    await insertNotification(client, {
      userId: ticket.reporterId,
      title: 'งานซ่อมพร้อมตรวจรับ',
      message: `${ticketNo} · รอตรวจรับ`,
      type: 'ticket_status',
      refType: 'ticket',
      refId: ticket.id,
    });
    const saved: TicketPhoto[] = [];
    for (const [i, file] of photos.entries()) {
      const image = await saveImageFile(file, `tickets/${ticketNo}`);
      const row = await repo.insertAttachment(client, {
        ticketId: ticket.id,
        type: 'closing_photo',
        image,
        uploadedBy: actor.id,
        sortOrder: earlier.nextOrder + i,
      });
      saved.push(toPhoto(row));
    }
    await audit(client, actor, 'ticket.submit_to_reporter', 'ticket', ticketNo, {
      from: ticket.status,
      to: 'waiting_inspect',
      attachmentCount: photos.length,
      totalClosingPhotos: earlier.count + photos.length,
    });
    return saved;
  });
  return { status: 'waiting_inspect' as const, photos: added };
}

export type InspectionInput = {
  result: string;
  note: string;
  signerName: string;
  signature: File | null;
};

export async function submitReporterInspection(
  user: McUser | null,
  ticketNo: string,
  input: InspectionInput
) {
  const actor = requireRole(user);
  const { result, signature } = input;
  if (result !== 'accepted' && result !== 'rejected') throw new AppError('กรุณาเลือกผลการตรวจรับ');
  const note = textOrNull(input.note);
  if (result === 'rejected' && !note) throw new AppError('กรุณาระบุเหตุผลที่ตรวจรับไม่ผ่าน');
  if (!signature) throw new AppError('กรุณาลงลายเซ็นผู้แจ้งก่อนยืนยันผลตรวจรับ');
  validateImageFile(signature);
  const signerName = text(input.signerName) || actor.fullName;

  return changeTicket(ticketNo, async (client, ticket) => {
    if (ticket.status !== 'waiting_inspect') {
      throw new AppError('ตรวจรับได้เฉพาะใบงานสถานะ "รอตรวจรับ" เท่านั้น');
    }
    const isStaff = REPAIR_STAFF.some((role) => actor.roles[role]);
    if (ticket.reporterId !== actor.id && !isStaff) {
      throw new AppError('เฉพาะผู้แจ้งหรือช่าง/ผู้ดูแลระบบเท่านั้นที่ลงนามตรวจรับได้');
    }

    const passed = result === 'accepted';
    const status = passed ? ('closed' as const) : ('repairing' as const);
    const image = await saveImageFile(signature, `tickets/${ticketNo}/inspection`);
    await repo.setInspected(client, ticket.id, {
      status,
      result,
      note,
      signatureUrl: image.filePath,
      signerName,
      by: actor,
    });
    if (passed) await repo.setClosed(client, ticket.id, actor);
    await repo.insertHistory(client, {
      ticketId: ticket.id,
      from: 'waiting_inspect',
      to: status,
      by: actor,
      note: passed ? `ผู้แจ้งตรวจรับและลงลายเซ็น: ${signerName}` : `ตรวจรับไม่ผ่าน: ${note}`,
    });
    await insertNotification(client, {
      userId: ticket.technicianId,
      title: passed ? 'ผู้แจ้งตรวจรับงานแล้ว' : 'ผู้แจ้งไม่ผ่านการตรวจรับ',
      message: `${ticketNo} · ${passed ? 'ปิดงานเรียบร้อย' : note}`,
      type: 'ticket_inspection',
      refType: 'ticket',
      refId: ticket.id,
    });
    await audit(client, actor, 'ticket.reporter_inspection', 'ticket', ticketNo, {
      result,
      signerName,
      note,
      signaturePath: image.filePath,
    });
    return {
      status,
      signatureUrl: image.filePath,
      signerName,
      signedAt: formatBuddhistFull(new Date()) ?? undefined,
      inspectionResult: result,
      inspectionNote: note ?? undefined,
    };
  });
}

export async function cancelTicket(user: McUser | null, ticketNo: string, reason: unknown) {
  const actor = requireRole(user, REPAIR_STAFF);
  const cleaned = text(reason);
  if (!cleaned) throw new AppError('กรุณาระบุเหตุผลการยกเลิก');

  await changeOpenTicket(ticketNo, async (client, ticket) => {
    await repo.setCancelled(client, ticket.id);
    await repo.insertHistory(client, {
      ticketId: ticket.id,
      from: ticket.status,
      to: 'cancelled',
      by: actor,
      note: cleaned,
    });
    await audit(client, actor, 'ticket.cancel', 'ticket', ticketNo, {
      from: ticket.status,
      reason: cleaned,
    });
  });
  return { status: 'cancelled' as const };
}

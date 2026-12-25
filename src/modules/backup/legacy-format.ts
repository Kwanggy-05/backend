type LegacyRow = Record<string, any>;
export type LegacyTables = Record<string, unknown[] | undefined>;

export const LEGACY_BACKUP_FORMAT = 'maintenance-nas-backup-v1';
export const LEGACY_BACKUP_WARNING = 'ไม่รวมรหัสผ่าน, session และ NAS token';

const STATUS_MAP: Record<string, string> = {
  waiting: 'รอช่างรับ',
  accepted: 'รับงาน',
  repairing: 'รับงาน',
  waiting_parts: 'รออะไหล่',
  waiting_vendor: 'รออะไหล่',
  done: 'รับงาน',
  need_replace: 'รออะไหล่',
  waiting_inspect: 'รับงาน',
  pending_cancel: 'รับงาน',
  closed: 'ปิดงาน',
  cancelled: 'ยกเลิกงาน',
};

const PRIORITY_MAP: Record<string, string> = {
  normal: 'ปกติ',
  urgent: 'เร่งด่วน',
  critical: 'เร่งด่วน',
};

function rowsOf(tables: LegacyTables, key: string): LegacyRow[] {
  const value = tables[key];
  return Array.isArray(value) ? (value as LegacyRow[]) : [];
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toIso(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

function toDateOnly(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const str = String(value);
  return str.length >= 10 ? str.slice(0, 10) : str;
}

function textOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value);
  return str.length ? str : null;
}

function textOrDash(value: unknown): string {
  return textOrNull(value) ?? '-';
}

function indexById(rows: LegacyRow[]) {
  const map = new Map<string, LegacyRow>();
  for (const row of rows) {
    if (row.id !== null && row.id !== undefined) map.set(String(row.id), row);
  }
  return map;
}

function sortById<T extends LegacyRow>(items: T[]): T[] {
  return items.sort((a, b) => Number(a.id ?? 0) - Number(b.id ?? 0));
}

function legacyStatus(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const key = String(value);
  return STATUS_MAP[key] ?? key;
}

function legacyPriority(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const key = String(value);
  return PRIORITY_MAP[key] ?? key;
}

function mapCollaborators(value: unknown): string {
  const raw = textOrNull(value)?.trim();
  if (!raw) return '[]';
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return JSON.stringify(parsed);
  } catch {
    // plain text collaborator list
  }
  const list = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return JSON.stringify(list);
}

function splitName(fullName: unknown) {
  const name = textOrNull(fullName)?.trim() ?? '';
  if (!name) return { firstName: '', lastName: '' };
  const spaceIndex = name.indexOf(' ');
  if (spaceIndex === -1) return { firstName: name, lastName: '' };
  return {
    firstName: name.slice(0, spaceIndex),
    lastName: name.slice(spaceIndex + 1).trim(),
  };
}

function userRoles(row: LegacyRow): string[] {
  const roles: string[] = [];
  if (row.is_reporter) roles.push('ผู้แจ้งซ่อม');
  if (row.is_technician) roles.push('ช่างผู้ซ่อม');
  if (row.is_supervisor) roles.push('Supervisor');
  if (row.is_admin) roles.push('Admin');
  return roles;
}

function mapUsers(userRows: LegacyRow[]) {
  return sortById(
    userRows.map((row) => {
      const { firstName, lastName } = splitName(row.full_name);
      const roles = userRoles(row);
      return {
        id: toNumber(row.id),
        employeeId: row.employee_code ?? null,
        firstName,
        lastName,
        phone: row.phone ?? null,
        nickname: row.nickname ?? null,
        department: row.department ?? null,
        position: row.position ?? null,
        role: JSON.stringify(roles),
        accountStatus: row.account_status ?? null,
        createdAt: toIso(row.created_at),
        updatedAt: toIso(row.updated_at),
        roles,
      };
    })
  );
}

export function toLegacyBackupPayload(input: {
  exportedAt: string;
  tables: LegacyTables;
}) {
  const { exportedAt, tables } = input;

  const userRows = rowsOf(tables, 'users');
  const masterRows = rowsOf(tables, 'master_data');
  const assetRows = rowsOf(tables, 'assets');
  const ticketRows = rowsOf(tables, 'tickets');
  const statusHistoryRows = rowsOf(tables, 'ticket_status_history');
  const repairLogRows = rowsOf(tables, 'ticket_repair_logs');
  const attachmentRows = rowsOf(tables, 'ticket_attachments');
  const sparePartRows = rowsOf(tables, 'spare_parts');
  const stockMovementRows = rowsOf(tables, 'stock_movements');
  const materialRequestRows = rowsOf(tables, 'material_requests');
  const transferDocRows = rowsOf(tables, 'stock_transfer_docs');
  const transferItemRows = rowsOf(tables, 'stock_transfer_items');
  const transferEvidenceRows = rowsOf(tables, 'stock_transfer_evidence');
  const auditLogRows = rowsOf(tables, 'audit_logs');
  const notificationRows = rowsOf(tables, 'notifications');
  const assetMap = indexById(assetRows);
  const userMap = new Map(userRows.map((row) => [String(row.id), row]));
  const masterMap = indexById(masterRows);
  const attachmentMap = new Map<string, LegacyRow[]>();

  for (const attachment of attachmentRows) {
    const key = String(attachment.ticket_id);
    const list = attachmentMap.get(key) ?? [];
    list.push(attachment);
    attachmentMap.set(key, list);
  }

  const users = mapUsers(userRows);

  const jobs = sortById(
    ticketRows.map((row) => {
      const reporter = row.reporter_id != null ? userMap.get(String(row.reporter_id)) : undefined;
      const technician =
        row.technician_id != null ? userMap.get(String(row.technician_id)) : undefined;
      const category =
        row.category_id != null ? masterMap.get(String(row.category_id)) : undefined;
      const zone = row.zone_id != null ? masterMap.get(String(row.zone_id)) : undefined;
      const asset = row.asset_id != null ? assetMap.get(String(row.asset_id)) : undefined;
      const attachments = attachmentMap.get(String(row.id)) ?? [];
      const reportPhoto = attachments.find((item) => item.attachment_type === 'reporter_photo');
      const closingPhoto = attachments.find((item) => item.attachment_type === 'closing_photo');
      const statusNote = [
        textOrNull(row.repair_result),
        textOrNull(row.inspection_note),
        textOrNull(row.vendor_note),
        textOrNull(row.replacement_reason),
      ]
        .filter(Boolean)
        .join(' · ');

      return {
        id: toNumber(row.id),
        legacySourceId: null,
        code: row.ticket_no ?? null,
        jobType: category?.name ?? textOrNull(row.category_short),
        jobSubType: null,
        zoneName: zone?.name ?? null,
        device: textOrDash(row.device_name),
        assetCode: textOrNull(row.asset_code) ?? textOrNull(asset?.asset_code),
        location: textOrDash(row.location),
        installedAt: '-',
        reporter: row.reporter_name ?? '',
        reporterEmployeeId: textOrNull(reporter?.employee_code),
        reporterNickname: textOrNull(reporter?.nickname),
        reporterDepartment: textOrNull(row.reporter_dept) ?? textOrNull(reporter?.department),
        reporterPosition: textOrNull(reporter?.position),
        reporterPhone: textOrNull(row.reporter_phone) ?? textOrNull(reporter?.phone),
        photoName: textOrNull(reportPhoto?.file_name),
        reportPhotoKey: textOrNull(reportPhoto?.file_path),
        symptom: row.issue ?? '',
        problemCategory: textOrNull(row.breakdown_group),
        priority: legacyPriority(row.urgency),
        status: legacyStatus(row.status),
        technician: textOrNull(row.technician_name),
        technicianEmployeeId: textOrNull(technician?.employee_code),
        technicianPhone: textOrNull(row.technician_phone) ?? textOrNull(technician?.phone),
        collaborators: mapCollaborators(row.working_with),
        cause: null,
        statusNote: statusNote || null,
        lastUpdatedBy: null,
        statusUpdatedAt: toIso(row.updated_at),
        completionPhotoKey: textOrNull(closingPhoto?.file_path),
        recipientName: textOrNull(row.reporter_signature_name) ?? textOrNull(row.service_receiver),
        recipientSignature: textOrNull(row.reporter_signature_url),
        acceptanceComment: textOrNull(row.inspection_note),
        acceptedByReporterAt: toIso(row.reporter_signed_at),
        createdAt: toIso(row.created_at),
        acceptedAt: toIso(row.accepted_at),
        closedAt: toIso(row.closed_at),
      };
    })
  );

  const statusHistory = sortById(
    statusHistoryRows.map((row) => {
      const changedBy =
        row.changed_by != null ? userMap.get(String(row.changed_by)) : undefined;
      return {
        id: toNumber(row.id),
        jobId: toNumber(row.ticket_id),
        status: legacyStatus(row.to_status),
        note: textOrNull(row.note),
        updatedBy: textOrNull(row.changed_by_name) ?? textOrNull(changedBy?.full_name),
        createdAt: toIso(row.changed_at),
      };
    })
  );

  const repairLogs = sortById(
    repairLogRows.map((row) => ({
      id: toNumber(row.id),
      jobId: toNumber(row.ticket_id),
      byUserId: toNumber(row.by_user_id),
      byName: row.by_name ?? null,
      loggedAt: toIso(row.logged_at),
      detail: row.detail ?? '',
      createdAt: toIso(row.created_at),
    }))
  );

  const parts = sortById(
    sparePartRows.map((row) => ({
      id: toNumber(row.id),
      code: row.code ?? null,
      barcode: row.barcode ?? null,
      name: row.name ?? null,
      unit: row.unit ?? null,
      costPerUnit: toNumber(row.cost_per_unit),
      reorderPoint: toNumber(row.reorder_point),
      stockQty: toNumber(row.stock_qty),
      categoryId: toNumber(row.category_id),
      imageUrl: row.image_url ?? null,
      erpMaterialCode: row.erp_material_code ?? null,
      supplierName: row.supplier_name ?? null,
      storageLocation: row.storage_location ?? null,
      isExternalPurchase: Boolean(row.is_external_purchase),
      priceMode: row.price_mode ?? null,
      vatRate: toNumber(row.vat_rate),
      costInclVat: toNumber(row.cost_incl_vat),
      isActive: Boolean(row.is_active),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    }))
  );

  const stockLedger = sortById(
    stockMovementRows.map((row) => ({
      id: toNumber(row.id),
      partId: toNumber(row.part_id),
      partName: row.part_name ?? null,
      movementType: row.movement_type ?? null,
      quantityChange: toNumber(row.quantity_change),
      balanceAfter: toNumber(row.balance_after),
      refDoc: row.ref_doc ?? null,
      actorId: toNumber(row.actor_id),
      actorName: row.actor_name ?? null,
      note: row.note ?? null,
      occurredAt: toIso(row.occurred_at),
      createdAt: toIso(row.created_at),
    }))
  );

  const masters = sortById(
    masterRows.map((row) => ({
      id: toNumber(row.id),
      groupCode: row.group_code ?? null,
      code: row.code ?? null,
      name: row.name ?? null,
      parentId: toNumber(row.parent_id),
      sortOrder: toNumber(row.sort_order),
      isActive: Boolean(row.is_active),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    }))
  );

  const assets = sortById(
    assetRows.map((row) => ({
      id: toNumber(row.id),
      assetCode: row.asset_code ?? null,
      name: row.name ?? null,
      model: row.model ?? null,
      serialNo: row.serial_no ?? null,
      locationId: toNumber(row.location_id),
      zoneId: toNumber(row.zone_id),
      warrantyEnd: toDateOnly(row.warranty_end),
      isActive: Boolean(row.is_active),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    }))
  );

  const pmPlans = sortById(
    rowsOf(tables, 'pm_plans').map((row) => ({
      id: toNumber(row.id),
      assetId: toNumber(row.asset_id),
      planName: row.plan_name ?? null,
      frequencyDays: toNumber(row.frequency_days),
      nextDue: toIso(row.next_due),
      checklist: row.checklist ?? null,
      isActive: Boolean(row.is_active),
      createdBy: toNumber(row.created_by),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    }))
  );

  const materialRequests = sortById(
    materialRequestRows.map((row) => ({
      id: toNumber(row.id),
      requestNo: row.request_no ?? null,
      jobId: toNumber(row.ticket_id),
      partId: toNumber(row.part_id),
      partCode: row.part_code ?? null,
      partName: row.part_name ?? null,
      qty: toNumber(row.qty),
      unit: row.unit ?? null,
      requesterId: toNumber(row.requester_id),
      requesterName: row.requester_name ?? null,
      status: row.status ?? null,
      erpDocNo: row.erp_doc_no ?? null,
      note: row.note ?? null,
      approvedBy: toNumber(row.approved_by),
      approvedAt: toIso(row.approved_at),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    }))
  );

  const auditLogs = sortById(
    auditLogRows.map((row) => {
      const detail = row.detail;
      return {
        id: toNumber(row.id),
        userId: toNumber(row.actor_id),
        action: row.action ?? null,
        entityType: row.entity_type ?? null,
        entityId: row.entity_id ?? null,
        details:
          detail === null || detail === undefined
            ? null
            : typeof detail === 'string'
              ? detail
              : JSON.stringify(detail),
        performedBy: row.actor_name ?? null,
        createdAt: toIso(row.occurred_at),
      };
    })
  );

  const notifications = sortById(
    notificationRows.map((row) => ({
      id: toNumber(row.id),
      userId: toNumber(row.user_id),
      title: row.title ?? null,
      message: row.message ?? null,
      type: row.type ?? null,
      refType: row.ref_type ?? null,
      refId: toNumber(row.ref_id),
      readAt: toIso(row.read_at),
      createdAt: toIso(row.created_at),
    }))
  );

  const branchStockIssues = sortById(
    transferDocRows.map((row) => ({
      id: toNumber(row.id),
      docNo: row.doc_no ?? null,
      mode: row.mode ?? null,
      sourceBranchId: toNumber(row.source_branch_id),
      sourceBranchName: row.source_branch_name ?? null,
      destBranchId: toNumber(row.dest_branch_id),
      destBranchName: row.dest_branch_name ?? null,
      sourceAddress: row.source_address ?? null,
      transferAt: toIso(row.transfer_at),
      keyerUserId: toNumber(row.keyer_user_id),
      keyerName: row.keyer_name ?? null,
      senderName: row.sender_name ?? null,
      receiverName: row.receiver_name ?? null,
      note: row.note ?? null,
      signatureKeyerUrl: row.signature_keyer_url ?? null,
      signatureSenderUrl: row.signature_sender_url ?? null,
      signatureReceiverUrl: row.signature_receiver_url ?? null,
      status: row.status ?? null,
      totalQty: toNumber(row.total_qty),
      totalAmount: toNumber(row.total_amount),
      createdBy: toNumber(row.created_by),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    }))
  );

  const branchStockIssueItems = sortById(
    transferItemRows.map((row) => ({
      id: toNumber(row.id),
      issueId: toNumber(row.doc_id),
      partId: toNumber(row.part_id),
      partCode: row.part_code ?? null,
      partName: row.part_name ?? null,
      barcode: row.barcode ?? null,
      qty: toNumber(row.qty),
      unit: row.unit ?? null,
      unitCost: toNumber(row.unit_cost),
      amount: toNumber(row.amount),
    }))
  );

  const branchStockIssuePhotos = sortById(
    transferEvidenceRows.map((row) => ({
      id: toNumber(row.id),
      issueId: toNumber(row.doc_id),
      filePath: row.file_path ?? null,
      fileName: row.file_name ?? null,
      mimeType: row.mime_type ?? null,
      sizeBytes: toNumber(row.size_bytes),
      capturedAt: toIso(row.captured_at),
      uploadedBy: toNumber(row.uploaded_by),
      uploadedAt: toIso(row.uploaded_at),
    }))
  );

  const files = [
    ...attachmentRows.map((row) => ({
      id: `ticket:${row.id}`,
      source: 'ticket_attachment',
      sourceId: toNumber(row.id),
      jobId: toNumber(row.ticket_id),
      type: row.attachment_type ?? null,
      key: row.file_path ?? null,
      name: row.file_name ?? null,
      mimeType: row.mime_type ?? null,
      sizeBytes: toNumber(row.size_bytes) ?? 0,
      capturedAt: toIso(row.captured_at),
      uploadedBy: toNumber(row.uploaded_by),
      uploadedAt: toIso(row.uploaded_at),
    })),
    ...transferEvidenceRows.map((row) => ({
      id: `transfer:${row.id}`,
      source: 'stock_transfer_evidence',
      sourceId: toNumber(row.id),
      issueId: toNumber(row.doc_id),
      type: 'transfer_evidence',
      key: row.file_path ?? null,
      name: row.file_name ?? null,
      mimeType: row.mime_type ?? null,
      sizeBytes: toNumber(row.size_bytes) ?? 0,
      capturedAt: toIso(row.captured_at),
      uploadedBy: toNumber(row.uploaded_by),
      uploadedAt: toIso(row.uploaded_at),
    })),
  ];

  return {
    format: LEGACY_BACKUP_FORMAT,
    exportedAt,
    warning: LEGACY_BACKUP_WARNING,
    summary: {
      jobs: jobs.length,
      parts: parts.length,
      stockTransactions: stockLedger.length,
      branchStockIssues: branchStockIssues.length,
      files: files.length,
      fileBytes: files.reduce((sum, file) => sum + Number(file.sizeBytes ?? 0), 0),
    },
    jobs,
    statusHistory,
    repairLogs,
    usedParts: [],
    parts,
    stockLedger,
    masters,
    assets,
    pmPlans,
    materialRequests,
    users,
    auditLogs,
    notifications,
    branchStockIssues,
    branchStockIssueItems,
    branchStockIssuePhotos,
    files,
  };
}

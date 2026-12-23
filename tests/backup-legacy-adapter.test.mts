import assert from 'node:assert/strict';
import { test } from 'bun:test';

import {
  LEGACY_BACKUP_FORMAT,
  LEGACY_BACKUP_WARNING,
  toLegacyBackupPayload,
} from '../src/services/backup-legacy-adapter.ts';

const ORIGINAL_TOP_LEVEL_KEYS = [
  'format',
  'exportedAt',
  'warning',
  'summary',
  'jobs',
  'statusHistory',
  'repairLogs',
  'usedParts',
  'parts',
  'stockLedger',
  'masters',
  'assets',
  'pmPlans',
  'materialRequests',
  'users',
  'auditLogs',
  'notifications',
  'branchStockIssues',
  'branchStockIssueItems',
  'branchStockIssuePhotos',
  'files',
];

const tables = {
  users: [
    {
      id: '1',
      employee_code: 'E001',
      full_name: 'สมชาย ใจดี',
      nickname: 'ชาย',
      department: 'ไอที',
      position: 'ช่าง',
      phone: '0800000000',
      account_status: 'active',
      is_reporter: true,
      is_technician: true,
      is_supervisor: false,
      is_admin: false,
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
    },
  ],
  master_data: [
    { id: '10', group_code: 'job_category', code: 'JOB-IT', name: 'งานไอที' },
    { id: '20', group_code: 'zone', code: 'ZONE-A', name: 'โซน A' },
  ],
  assets: [{ id: '30', asset_code: 'AST-1', name: 'Computer' }],
  tickets: [
    {
      id: '100',
      ticket_no: 'MT-2612-00001',
      created_at: '2026-12-01T01:00:00.000Z',
      reporter_id: '1',
      reporter_name: 'สมชาย ใจดี',
      reporter_dept: 'ไอที',
      reporter_phone: '0800000000',
      technician_id: '1',
      technician_name: 'สมชาย ใจดี',
      technician_phone: '0800000000',
      category_id: '10',
      zone_id: '20',
      asset_id: '30',
      asset_code: null,
      issue: 'เปิดไม่ติด',
      device_name: 'PC',
      location: 'ชั้น 2',
      breakdown_group: 'hardware',
      urgency: 'urgent',
      status: 'closed',
      working_with: 'สมหญิง',
      repair_result: 'เปลี่ยนอะไหล่',
      inspection_note: null,
      service_receiver: 'หัวหน้า',
      reporter_signature_url: '/sig.png',
      reporter_signature_name: 'สมชาย ใจดี',
      reporter_signed_at: '2026-12-01T03:00:00.000Z',
      accepted_at: '2026-12-01T01:30:00.000Z',
      closed_at: '2026-12-01T03:00:00.000Z',
      updated_at: '2026-12-01T03:00:00.000Z',
    },
  ],
  ticket_status_history: [
    {
      id: '1',
      ticket_id: '100',
      to_status: 'closed',
      changed_by: '1',
      changed_by_name: 'สมชาย ใจดี',
      changed_at: '2026-12-01T03:00:00.000Z',
      note: 'ปิดงาน',
    },
  ],
  ticket_repair_logs: [
    {
      id: '1',
      ticket_id: '100',
      by_user_id: '1',
      by_name: 'สมชาย ใจดี',
      logged_at: '2026-12-01T02:00:00.000Z',
      detail: 'เปลี่ยนอะไหล่',
      created_at: '2026-12-01T02:00:00.000Z',
    },
  ],
  ticket_attachments: [
    {
      id: '2',
      ticket_id: '100',
      attachment_type: 'reporter_photo',
      file_path: '/uploads/a.jpg',
      file_name: 'a.jpg',
      mime_type: 'image/jpeg',
      size_bytes: '1024',
      captured_at: '2026-12-01T01:00:00.000Z',
      uploaded_by: '1',
      uploaded_at: '2026-12-01T01:00:00.000Z',
    },
    {
      id: '3',
      ticket_id: '100',
      attachment_type: 'closing_photo',
      file_path: '/uploads/b.jpg',
      file_name: 'b.jpg',
      mime_type: 'image/jpeg',
      size_bytes: '2048',
      captured_at: '2026-12-01T02:30:00.000Z',
      uploaded_by: '1',
      uploaded_at: '2026-12-01T02:30:00.000Z',
    },
  ],
  audit_logs: [
    {
      id: '1',
      occurred_at: '2026-12-01T03:00:00.000Z',
      actor_id: '1',
      actor_name: 'สมชาย ใจดี',
      action: 'ticket.status_change',
      entity_type: 'ticket',
      entity_id: 'MT-2612-00001',
      detail: { to: 'closed' },
    },
  ],
};

test('legacy backup adapter matches original envelope and maps core data', () => {
  const payload = toLegacyBackupPayload({
    exportedAt: '2026-12-22T02:36:50.058Z',
    tables,
  });

  assert.deepEqual(Object.keys(payload), ORIGINAL_TOP_LEVEL_KEYS);
  assert.equal(payload.format, LEGACY_BACKUP_FORMAT);
  assert.equal(payload.exportedAt, '2026-12-22T02:36:50.058Z');
  assert.equal(payload.warning, LEGACY_BACKUP_WARNING);
  assert.deepEqual(payload.summary, {
    jobs: 1,
    parts: 0,
    stockTransactions: 0,
    branchStockIssues: 0,
    files: 2,
    fileBytes: 3072,
  });

  const job = payload.jobs[0];
  assert.equal(job.id, 100);
  assert.equal(job.legacySourceId, null);
  assert.equal(job.code, 'MT-2612-00001');
  assert.equal(job.jobType, 'งานไอที');
  assert.equal(job.zoneName, 'โซน A');
  assert.equal(job.assetCode, 'AST-1');
  assert.equal(job.device, 'PC');
  assert.equal(job.location, 'ชั้น 2');
  assert.equal(job.installedAt, '-');
  assert.equal(job.reporter, 'สมชาย ใจดี');
  assert.equal(job.reporterEmployeeId, 'E001');
  assert.equal(job.reporterNickname, 'ชาย');
  assert.equal(job.reporterDepartment, 'ไอที');
  assert.equal(job.reporterPosition, 'ช่าง');
  assert.equal(job.reporterPhone, '0800000000');
  assert.equal(job.photoName, 'a.jpg');
  assert.equal(job.reportPhotoKey, '/uploads/a.jpg');
  assert.equal(job.completionPhotoKey, '/uploads/b.jpg');
  assert.equal(job.symptom, 'เปิดไม่ติด');
  assert.equal(job.problemCategory, 'hardware');
  assert.equal(job.priority, 'เร่งด่วน');
  assert.equal(job.status, 'ปิดงาน');
  assert.equal(job.technician, 'สมชาย ใจดี');
  assert.equal(job.technicianEmployeeId, 'E001');
  assert.equal(job.technicianPhone, '0800000000');
  assert.equal(job.collaborators, '["สมหญิง"]');
  assert.equal(job.statusNote, 'เปลี่ยนอะไหล่');
  assert.equal(job.recipientName, 'สมชาย ใจดี');
  assert.equal(job.recipientSignature, '/sig.png');
  assert.equal(job.acceptedByReporterAt, '2026-12-01T03:00:00.000Z');
  assert.equal(job.createdAt, '2026-12-01T01:00:00.000Z');
  assert.equal(job.acceptedAt, '2026-12-01T01:30:00.000Z');
  assert.equal(job.closedAt, '2026-12-01T03:00:00.000Z');

  assert.deepEqual(payload.statusHistory, [
    {
      id: 1,
      jobId: 100,
      status: 'ปิดงาน',
      note: 'ปิดงาน',
      updatedBy: 'สมชาย ใจดี',
      createdAt: '2026-12-01T03:00:00.000Z',
    },
  ]);

  assert.equal(payload.repairLogs.length, 1);
  assert.equal(payload.repairLogs[0].jobId, 100);
  assert.equal(payload.repairLogs[0].detail, 'เปลี่ยนอะไหล่');

  assert.equal(payload.users.length, 1);
  assert.equal(payload.users[0].employeeId, 'E001');
  assert.equal(payload.users[0].firstName, 'สมชาย');
  assert.equal(payload.users[0].lastName, 'ใจดี');
  assert.deepEqual(payload.users[0].roles, ['ผู้แจ้งซ่อม', 'ช่างผู้ซ่อม']);
  assert.equal(payload.users[0].role, JSON.stringify(['ผู้แจ้งซ่อม', 'ช่างผู้ซ่อม']));

  assert.deepEqual(payload.auditLogs, [
    {
      id: 1,
      userId: 1,
      action: 'ticket.status_change',
      entityType: 'ticket',
      entityId: 'MT-2612-00001',
      details: JSON.stringify({ to: 'closed' }),
      performedBy: 'สมชาย ใจดี',
      createdAt: '2026-12-01T03:00:00.000Z',
    },
  ]);

  assert.equal(payload.masters.length, 2);
  assert.equal(payload.masters[0].groupCode, 'job_category');
  assert.equal(payload.assets.length, 1);
  assert.equal(payload.assets[0].assetCode, 'AST-1');
  assert.equal(payload.files.length, 2);
  assert.equal(payload.files[0].key, '/uploads/a.jpg');
});

test('legacy backup adapter handles missing tables with empty arrays', () => {
  const payload = toLegacyBackupPayload({
    exportedAt: '2026-12-22T02:36:50.058Z',
    tables: {},
  });

  assert.deepEqual(Object.keys(payload), ORIGINAL_TOP_LEVEL_KEYS);
  assert.deepEqual(payload.summary, {
    jobs: 0,
    parts: 0,
    stockTransactions: 0,
    branchStockIssues: 0,
    files: 0,
    fileBytes: 0,
  });
  assert.deepEqual(payload.jobs, []);
  assert.deepEqual(payload.statusHistory, []);
  assert.deepEqual(payload.files, []);
});

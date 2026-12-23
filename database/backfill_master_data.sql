-- =============================================================================
-- Maintenance Control — Backfill missing master data & FK links
-- Idempotent: safe to run more than once.
-- =============================================================================

BEGIN;

-- 1. Allow master_data group_code = 'part_category'
ALTER TABLE master_data DROP CONSTRAINT IF EXISTS master_data_group_code_check;
ALTER TABLE master_data
  ADD CONSTRAINT master_data_group_code_check CHECK (group_code IN (
    'location', 'zone', 'job_category', 'issue_topic', 'unit',
    'department', 'position', 'section', 'breakdown_group',
    'erp_doc_prefix', 'part_category'
  ));

-- 2. Missing master data
INSERT INTO master_data (group_code, code, name, sort_order) VALUES
  ('section',      'SEC-MAINT',    'ส่วนงานซ่อมบำรุงเทคนิค', 1),
  ('section',      'SEC-ASRS',     'ส่วนงาน Support ASRS', 2),
  ('job_category', 'JOB-GEN',      'งานซ่อมบำรุงทั่วไป', 3),
  ('job_category', 'JOB-ASRS',     'งานซ่อม ASRS', 4),
  ('job_category', 'JOB-UTIL',     'งานสาธารณูปโภค', 5),
  ('job_category', 'JOB-PM-ASRS',  'งาน PM ASRS', 6),
  ('part_category', 'PART-EL',     'ไฟฟ้า', 1),
  ('part_category', 'PART-ASRS',   'ASRS', 2),
  ('part_category', 'PART-MECH',   'เครื่องกล', 3),
  ('part_category', 'PART-UTIL',   'สาธารณูปโภค', 4),
  ('part_category', 'PART-IT',     'ไอที', 5),
  ('zone', 'ZONE-A',     'โซน A', 1),
  ('zone', 'ZONE-B',     'โซน B', 2),
  ('zone', 'ZONE-C',     'โซน C', 3),
  ('zone', 'ZONE-ASRS',  'โซน ASRS', 4),
  ('location', 'DC-01',  'ศูนย์กระจายสินค้า', 0),
  ('location', 'ASRS',   'พื้นที่ ASRS', 0),
  ('job_category', 'MT', 'งานซ่อมบำรุง', 0),
  ('department', 'ROOT', 'ฝ่ายปฏิบัติการ', 0)
ON CONFLICT (group_code, code) DO NOTHING;

-- 3. Resolve previously dangling parentCode values (DC-01, ASRS, MT, ROOT)
UPDATE master_data c
SET parent_id = p.id
FROM master_data p
WHERE p.group_code = c.group_code
  AND (
    (c.group_code = 'location' AND c.code IN ('WH-A', 'WH-B') AND p.code = 'DC-01') OR
    (c.group_code = 'location' AND c.code = 'ASRS-C' AND p.code = 'ASRS') OR
    (c.group_code = 'job_category' AND c.code IN ('JOB-EL', 'JOB-IT') AND p.code = 'MT') OR
    (c.group_code = 'department' AND c.code = 'DEP-01' AND p.code = 'ROOT')
  );

-- 4. users.section_id
UPDATE users u
SET section_id = m.id
FROM master_data m
WHERE m.group_code = 'section'
  AND m.code = CASE
    WHEN u.employee_code IN ('0188402109', '0195501122') THEN 'SEC-ASRS'
    ELSE 'SEC-MAINT'
  END;

-- 5. tickets.section_id
UPDATE tickets t
SET section_id = m.id
FROM master_data m
WHERE m.group_code = 'section'
  AND m.code = CASE
    WHEN t.ticket_no IN ('MC-2611-00215', 'MC-2612-00325', 'MC-2612-00339') THEN 'SEC-ASRS'
    ELSE 'SEC-MAINT'
  END;

-- 6. tickets.category_id (mapping from mock-data.ts)
UPDATE tickets t
SET category_id = m.id
FROM master_data m
WHERE m.group_code = 'job_category'
  AND m.code = CASE t.ticket_no
    WHEN 'MC-2610-00108' THEN 'JOB-EL'
    WHEN 'MC-2610-00142' THEN 'JOB-GEN'
    WHEN 'MC-2611-00215' THEN 'JOB-ASRS'
    WHEN 'MC-2611-00289' THEN 'JOB-UTIL'
    WHEN 'MC-2612-00311' THEN 'JOB-IT'
    WHEN 'MC-2612-00319' THEN 'JOB-EL'
    WHEN 'MC-2612-00325' THEN 'JOB-ASRS'
    WHEN 'MC-2612-00330' THEN 'JOB-GEN'
    WHEN 'MC-2612-00334' THEN 'JOB-IT'
    WHEN 'MC-2612-00339' THEN 'JOB-PM-ASRS'
    WHEN 'MC-2612-00342' THEN 'JOB-IT'
    WHEN 'MC-2612-00348' THEN 'JOB-UTIL'
    ELSE NULL
  END;

-- 7. spare_parts.category_id
UPDATE spare_parts p
SET category_id = m.id
FROM master_data m
WHERE m.group_code = 'part_category'
  AND m.code = CASE p.code
    WHEN 'EL-LED-120' THEN 'PART-EL'
    WHEN 'AS-SNS-04'  THEN 'PART-ASRS'
    WHEN 'MT-BLT-62'  THEN 'PART-MECH'
    WHEN 'PL-SL-08'   THEN 'PART-UTIL'
    WHEN 'IT-TH-203'  THEN 'PART-IT'
    ELSE NULL
  END;

-- 8. Replace temporary asset codes M-01..M-05 with meaningful asset codes
UPDATE assets
SET asset_code = CASE asset_code
  WHEN 'M-01' THEN 'CRN-A01'
  WHEN 'M-02' THEN 'CRN-A02'
  WHEN 'M-03' THEN 'CVY-C04'
  WHEN 'M-04' THEN 'LFT-B02'
  WHEN 'M-05' THEN 'DCK-D12'
  ELSE asset_code
END
WHERE asset_code IN ('M-01', 'M-02', 'M-03', 'M-04', 'M-05');

UPDATE assets
SET location_id = (
      SELECT id FROM master_data
      WHERE group_code = 'location' AND code = CASE asset_code
        WHEN 'CRN-A01' THEN 'WH-A'
        WHEN 'CRN-A02' THEN 'WH-B'
        WHEN 'CVY-C04' THEN 'ASRS-C'
        WHEN 'LFT-B02' THEN 'ASRS-C'
        WHEN 'DCK-D12' THEN 'WH-B'
      END
    ),
    zone_id = (
      SELECT id FROM master_data
      WHERE group_code = 'zone' AND code = CASE asset_code
        WHEN 'CRN-A01' THEN 'ZONE-A'
        WHEN 'CRN-A02' THEN 'ZONE-B'
        WHEN 'CVY-C04' THEN 'ZONE-C'
        WHEN 'LFT-B02' THEN 'ZONE-ASRS'
        WHEN 'DCK-D12' THEN 'ZONE-B'
      END
    )
WHERE asset_code IN ('CRN-A01', 'CRN-A02', 'CVY-C04', 'LFT-B02', 'DCK-D12');

-- 9. Link a few imported tickets to assets by issue content
UPDATE tickets t
SET asset_id = a.id,
    asset_code = a.asset_code
FROM assets a
WHERE (
    (t.ticket_no = 'MC-2611-00215' AND a.asset_code = 'CVY-C04') OR
    (t.ticket_no = 'MC-2612-00325' AND a.asset_code = 'LFT-B02') OR
    (t.ticket_no = 'MC-2610-00142' AND a.asset_code = 'DCK-D12') OR
    (t.ticket_no = 'MC-2612-00339' AND a.asset_code = 'CVY-C04')
  );

-- 10. Backfill technician_id / closer_id from clearly matching masked names
UPDATE tickets t
SET technician_id = u.id,
    technician_phone = COALESCE(t.technician_phone, u.phone)
FROM users u
WHERE u.employee_code = '0191203344' AND t.technician_name LIKE 'กิตติพงษ์%';
UPDATE tickets t
SET technician_id = u.id,
    technician_phone = COALESCE(t.technician_phone, u.phone)
FROM users u
WHERE u.employee_code = '0195501122' AND t.technician_name LIKE 'อนุชา%';
UPDATE tickets t
SET technician_id = u.id,
    technician_phone = COALESCE(t.technician_phone, u.phone)
FROM users u
WHERE u.employee_code = '0201104488' AND t.technician_name LIKE 'สมชาย%';
UPDATE tickets t
SET technician_id = u.id,
    technician_phone = COALESCE(t.technician_phone, u.phone)
FROM users u
WHERE u.employee_code = '0188402109' AND t.technician_name LIKE 'ธนากร%';

UPDATE tickets t
SET closer_id = u.id
FROM users u
WHERE u.employee_code = '0191203344' AND t.closer_name LIKE 'กิตติพงษ์%';
UPDATE tickets t
SET closer_id = u.id
FROM users u
WHERE u.employee_code = '0195501122' AND t.closer_name LIKE 'อนุชา%';
UPDATE tickets t
SET closer_id = u.id
FROM users u
WHERE u.employee_code = '0201104488' AND t.closer_name LIKE 'สมชาย%';
UPDATE tickets t
SET closer_id = u.id
FROM users u
WHERE u.employee_code = '0188402109' AND t.closer_name LIKE 'ธนากร%';

-- 11. Give PM plans a next_due if it was never imported (idempotent)
UPDATE pm_plans
SET next_due = CURRENT_DATE + ((id::int) * 5 - 10)
WHERE next_due IS NULL;

-- 12. Revoke synthetic mock NAS token (unusable hash)
UPDATE nas_tokens
SET status = 'revoked',
    revoked_at = COALESCE(revoked_at, now())
WHERE masked_token LIKE 'nas_mock%'
  AND status = 'active';

-- 13. Seed initial status history for imported tickets that have none
INSERT INTO ticket_status_history (ticket_id, from_status, to_status, changed_by_name, changed_at, note)
SELECT t.id, NULL, t.status, t.reporter_name, t.created_at, 'นำเข้าข้อมูลตั้งต้น'
FROM tickets t
WHERE NOT EXISTS (SELECT 1 FROM ticket_status_history h WHERE h.ticket_id = t.id);

COMMIT;

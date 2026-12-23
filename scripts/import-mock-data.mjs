import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

import pg from 'pg';

try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch {
  // Fall back to environment variables supplied by the shell.
}

const mock = await import('../../starter-next-ts/src/sections/maintenance-control/mock-data.ts');

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

const summary = [];

const pad = (v) => String(v).padStart(2, '0');

function parseBuddhist(input) {
  if (!input || input === '-') return null;
  const m = String(input).match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (!m) return null;
  const [, d, mo, y, hh = '0', mi = '0', ss = '0'] = m;
  return `${Number(y) - 543}-${pad(mo)}-${pad(d)}T${pad(hh)}:${pad(mi)}:${pad(ss)}+07:00`;
}

function report(dataset, result) {
  summary.push({ dataset, ...result });
  const status = result.failed.length ? 'PARTIAL' : 'OK';
  console.log(
    `[${status}] ${dataset}: inserted=${result.inserted}, skipped=${result.skipped}, failed=${result.failed.length}`
  );
  for (const w of result.warnings ?? []) console.log(`    ! ${w}`);
  for (const f of result.failed) console.log(`    x ${f.key}: ${f.error}`);
}

async function attempt(client, result, key, fn) {
  await client.query('SAVEPOINT rec');
  try {
    const value = await fn();
    await client.query('RELEASE SAVEPOINT rec');
    return value;
  } catch (err) {
    await client.query('ROLLBACK TO SAVEPOINT rec');
    result.failed.push({ key, error: err.message });
    return undefined;
  }
}

const MASTER_GROUP_MAP = {
  สถานที่: 'location',
  โซน: 'zone',
  ประเภทงาน: 'job_category',
  หัวข้องาน: 'issue_topic',
  หน่วยนับ: 'unit',
  แผนก: 'department',
  ตำแหน่ง: 'position',
  ส่วนงาน: 'section',
  'กลุ่ม Breakdown': 'breakdown_group',
};

const MOVEMENT_TYPE_MAP = {
  รับเข้า: 'receive',
  เบิกใช้: 'issue',
  จ่ายสาขา: 'branch_issue',
  ยืมทดสอบ: 'loan_out',
  นำไปประกอบ: 'assembly_out',
  คืนคลัง: 'return_in',
  ยกเลิกใบเบิก: 'cancel_in',
  ปรับยอด: 'adjust',
};

const MATERIAL_STATUS_MAP = {
  รออนุมัติ: 'pending',
  อนุมัติแล้ว: 'approved',
  'เบิก ERP แล้ว': 'erp_issued',
  ปฏิเสธ: 'rejected',
};

const URGENCY_MAP = { ปกติ: 'normal', เร่งด่วน: 'urgent', วิกฤต: 'critical' };

const client = await pool.connect();

function hashInitialPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

const EXTRA_MASTER_DATA = [
  { group_code: 'section', code: 'SEC-MAINT', name: 'ส่วนงานซ่อมบำรุงเทคนิค', sort_order: 1 },
  { group_code: 'section', code: 'SEC-ASRS', name: 'ส่วนงาน Support ASRS', sort_order: 2 },
  { group_code: 'job_category', code: 'JOB-GEN', name: 'งานซ่อมบำรุงทั่วไป', sort_order: 3 },
  { group_code: 'job_category', code: 'JOB-ASRS', name: 'งานซ่อม ASRS', sort_order: 4 },
  { group_code: 'job_category', code: 'JOB-UTIL', name: 'งานสาธารณูปโภค', sort_order: 5 },
  { group_code: 'job_category', code: 'JOB-PM-ASRS', name: 'งาน PM ASRS', sort_order: 6 },
  { group_code: 'part_category', code: 'PART-EL', name: 'ไฟฟ้า', sort_order: 1 },
  { group_code: 'part_category', code: 'PART-ASRS', name: 'ASRS', sort_order: 2 },
  { group_code: 'part_category', code: 'PART-MECH', name: 'เครื่องกล', sort_order: 3 },
  { group_code: 'part_category', code: 'PART-UTIL', name: 'สาธารณูปโภค', sort_order: 4 },
  { group_code: 'part_category', code: 'PART-IT', name: 'ไอที', sort_order: 5 },
  { group_code: 'zone', code: 'ZONE-A', name: 'โซน A', sort_order: 1 },
  { group_code: 'zone', code: 'ZONE-B', name: 'โซน B', sort_order: 2 },
  { group_code: 'zone', code: 'ZONE-C', name: 'โซน C', sort_order: 3 },
  { group_code: 'zone', code: 'ZONE-ASRS', name: 'โซน ASRS', sort_order: 4 },
  { group_code: 'location', code: 'DC-01', name: 'ศูนย์กระจายสินค้า', sort_order: 0 },
  { group_code: 'location', code: 'ASRS', name: 'พื้นที่ ASRS', sort_order: 0 },
  { group_code: 'department', code: 'ROOT', name: 'ฝ่ายปฏิบัติการ', sort_order: 0 },
];

const PART_CATEGORY_BY_NAME = {
  ไฟฟ้า: 'PART-EL',
  ASRS: 'PART-ASRS',
  เครื่องกล: 'PART-MECH',
  สาธารณูปโภค: 'PART-UTIL',
  ไอที: 'PART-IT',
};

const ASSET_CODE_BY_MOCK = {
  'M-01': 'CRN-A01',
  'M-02': 'CRN-A02',
  'M-03': 'CVY-C04',
  'M-04': 'LFT-B02',
  'M-05': 'DCK-D12',
};

const ASSET_LOCATION_BY_CODE = {
  'CRN-A01': { location: 'WH-A', zone: 'ZONE-A' },
  'CRN-A02': { location: 'WH-B', zone: 'ZONE-B' },
  'CVY-C04': { location: 'ASRS-C', zone: 'ZONE-C' },
  'LFT-B02': { location: 'ASRS-C', zone: 'ZONE-ASRS' },
  'DCK-D12': { location: 'WH-B', zone: 'ZONE-B' },
};

try {
  await client.query('BEGIN');

  // 1. master_data
  {
    const result = { inserted: 0, skipped: 0, failed: [], warnings: [] };
    let unresolvedParents = 0;
    await client.query(`ALTER TABLE master_data DROP CONSTRAINT IF EXISTS master_data_group_code_check`);
    await client.query(
      `ALTER TABLE master_data ADD CONSTRAINT master_data_group_code_check CHECK (group_code IN (
         'location', 'zone', 'job_category', 'issue_topic', 'unit',
         'department', 'position', 'section', 'breakdown_group',
         'erp_doc_prefix', 'part_category'
       ))`
    );
    for (const row of EXTRA_MASTER_DATA) {
      const res = await client.query(
        `INSERT INTO master_data (group_code, code, name, sort_order)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (group_code, code) DO NOTHING`,
        [row.group_code, row.code, row.name, row.sort_order]
      );
      if (res.rowCount > 0) result.inserted += 1;
      else result.skipped += 1;
    }
    for (const item of mock.INITIAL_MASTER_DATA) {
      const groupCode = MASTER_GROUP_MAP[item.group];
      if (!groupCode) {
        result.failed.push({ key: item.id, error: `unknown group "${item.group}"` });
        continue;
      }
      const value = await attempt(client, result, item.id, async () => {
        const res = await client.query(
          `INSERT INTO master_data (group_code, code, name, sort_order)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (group_code, code) DO NOTHING
           RETURNING id`,
          [groupCode, item.code, item.name, item.order]
        );
        if (res.rowCount > 0) {
          result.inserted += 1;
          return res.rows[0].id;
        }
        result.skipped += 1;
        const existing = await client.query(
          `SELECT id FROM master_data WHERE group_code = $1 AND code = $2`,
          [groupCode, item.code]
        );
        return existing.rows[0].id;
      });
      if (value && item.parentCode && item.parentCode !== '-') {
        const parentGroup = groupCode;
        const parent = await client.query(
          `SELECT id FROM master_data WHERE group_code = $1 AND code = $2 LIMIT 1`,
          [parentGroup, item.parentCode]
        );
        if (parent.rowCount > 0) {
          await client.query(`UPDATE master_data SET parent_id = $1 WHERE id = $2`, [
            parent.rows[0].id,
            value,
          ]);
        } else {
          unresolvedParents += 1;
        }
      }
    }
    if (unresolvedParents) {
      result.warnings.push(
        `parentCode ${unresolvedParents}/${mock.INITIAL_MASTER_DATA.length} rows not found in mock data -> parent_id NULL`
      );
    }
    report('master_data (INITIAL_MASTER_DATA)', result);
  }

  const masterRes = await client.query(`SELECT id, group_code, code, name FROM master_data`);
  const masterByName = new Map(masterRes.rows.map((r) => [`${r.group_code}|${r.name}`, r.id]));

  // 2. users
  {
    const result = {
      inserted: 0,
      skipped: 0,
      failed: [],
      warnings: [
        'mock has no password_hash -> placeholder "!mock-import-no-login" inserted (accounts cannot log in)',
      ],
    };
    let noSection = 0;
    for (const m of mock.INITIAL_MEMBERS) {
      const sectionId = masterByName.get(`section|${m.section}`) ?? null;
      if (!sectionId) noSection += 1;
      await attempt(client, result, m.employeeCode, async () => {
        const res = await client.query(
          `INSERT INTO users (
             employee_code, full_name, nickname, department, position, section_id, phone,
             password_hash, account_status, online, last_seen_at,
             is_reporter, is_technician, is_supervisor, is_admin
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
           ON CONFLICT (employee_code) DO NOTHING
           RETURNING id`,
          [
            m.employeeCode,
            m.fullName,
            m.nickname || null,
            m.department || null,
            m.position || null,
            sectionId,
            m.phone || null,
            '!mock-import-no-login',
            m.accountStatus === 'ใช้งาน' ? 'active' : 'suspended',
            m.online,
            parseBuddhist(m.lastSeen),
            m.roles.reporter,
            m.roles.technician,
            m.roles.supervisor,
            m.roles.admin,
          ]
        );
        if (res.rowCount > 0) result.inserted += 1;
        else result.skipped += 1;
      });
    }
    if (noSection) {
      result.warnings.push(
        `section_id NULL for ${noSection}/${mock.INITIAL_MEMBERS.length} users (no master_data group "section" in initial mock)`
      );
    }
    report('users (INITIAL_MEMBERS)', result);
  }

  const userRes = await client.query(`SELECT id, full_name FROM users`);
  const userIdByName = new Map(userRes.rows.map((r) => [r.full_name, r.id]));

  // 3. spare_parts
  {
    const result = { inserted: 0, skipped: 0, failed: [], warnings: [] };
    let noCategory = 0;
    for (const p of mock.INITIAL_SPARE_PARTS) {
      const partCatCode = PART_CATEGORY_BY_NAME[p.category];
      const categoryId = partCatCode ? (masterByName.get(`part_category|${partCatCode}`) ?? null) : null;
      if (!categoryId) noCategory += 1;
      await attempt(client, result, p.code, async () => {
        const res = await client.query(
          `INSERT INTO spare_parts (code, barcode, name, unit, cost_per_unit, reorder_point, stock_qty, category_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (code) DO NOTHING
           RETURNING id`,
          [p.code, p.barcode || null, p.name, p.unit, p.costPerUnit, p.reorderPoint, p.stockQty, categoryId]
        );
        if (res.rowCount > 0) result.inserted += 1;
        else result.skipped += 1;
      });
    }
    if (noCategory) {
      result.warnings.push(
        `category_id NULL for ${noCategory}/${mock.INITIAL_SPARE_PARTS.length} parts (mock category names do not match master_data)`
      );
    }
    report('spare_parts (INITIAL_SPARE_PARTS)', result);
  }

  const partRes = await client.query(`SELECT id, code, name FROM spare_parts`);
  const partIdByCode = new Map(partRes.rows.map((r) => [r.code, r.id]));
  const partIdByName = new Map(partRes.rows.map((r) => [r.name, r.id]));

  // 4. tickets
  {
    const result = { inserted: 0, skipped: 0, failed: [], warnings: [] };
    let noSection = 0;
    let noCategory = 0;
    const missingCategories = new Set();
    for (const t of mock.INITIAL_TICKETS) {
      const sectionId = masterByName.get(`section|${t.section}`) ?? null;
      if (!sectionId) noSection += 1;
      const categoryId = masterByName.get(`job_category|${t.category}`) ?? null;
      if (!categoryId) {
        noCategory += 1;
        missingCategories.add(t.category);
      }
      const cleanName = (v) => (!v || v === '-' ? null : v);
      await attempt(client, result, t.id, async () => {
        const res = await client.query(
          `INSERT INTO tickets (
             ticket_no, queue_no, created_at,
             reporter_name, reporter_dept, reporter_phone,
             technician_name, closer_name,
             section_id, category_id, category_short, issue, location,
             asset_code, breakdown_group,
             urgency, status, carried_over, critical,
             duration_hours, parts_cost, vat_cost, extra_cost,
             accepted_at, closed_at
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)
           ON CONFLICT (ticket_no) DO NOTHING
           RETURNING id`,
          [
            t.id,
            t.queueNo,
            parseBuddhist(t.createdAt),
            t.reporterName,
            t.reporterDept || null,
            t.reporterPhone || null,
            cleanName(t.technicianName),
            cleanName(t.closerName),
            sectionId,
            categoryId,
            t.categoryShort || null,
            t.issue,
            t.location || null,
            t.assetCode || null,
            t.breakdownGroup || null,
            URGENCY_MAP[t.urgency] ?? 'normal',
            t.status,
            Boolean(t.carriedOver),
            Boolean(t.critical),
            t.durationHours,
            t.partsCost,
            t.vatCost,
            t.extraCost,
            parseBuddhist(t.acceptedAt),
            parseBuddhist(t.closedAt),
          ]
        );
        if (res.rowCount > 0) result.inserted += 1;
        else result.skipped += 1;
      });
    }
    if (noSection) {
      result.warnings.push(
        `section_id NULL for ${noSection}/${mock.INITIAL_TICKETS.length} tickets (no master_data group "section")`
      );
    }
    if (noCategory) {
      result.warnings.push(
        `category_id NULL for ${noCategory}/${mock.INITIAL_TICKETS.length} tickets; missing categories: ${[...missingCategories].join(', ')}`
      );
    }
    result.warnings.push(
      'reporter_id NULL for imported mock reporters (names are masked and cannot match users)'
    );
    result.warnings.push(
      'mock has no repairLogs array in current tickets -> ticket_repair_logs not populated'
    );
    report('tickets (INITIAL_TICKETS)', result);

    // Backfill technician_id / closer_id from clearly matching masked names
    const techMatches = [
      ['0191203344', 'กิตติพงษ์'],
      ['0195501122', 'อนุชา'],
      ['0201104488', 'สมชาย'],
      ['0188402109', 'ธนากร'],
    ];
    for (const [code, prefix] of techMatches) {
      await client.query(
        `UPDATE tickets t
         SET technician_id = u.id, technician_phone = COALESCE(t.technician_phone, u.phone)
         FROM users u
         WHERE u.employee_code = $1 AND t.technician_name LIKE $2`,
        [code, `${prefix}%`]
      );
      await client.query(
        `UPDATE tickets t
         SET closer_id = u.id
         FROM users u
         WHERE u.employee_code = $1 AND t.closer_name LIKE $2`,
        [code, `${prefix}%`]
      );
    }
  }

  const ticketRes = await client.query(`SELECT id, ticket_no FROM tickets`);
  const ticketIdByNo = new Map(ticketRes.rows.map((r) => [r.ticket_no, r.id]));

  // 5. stock_movements
  {
    const result = { inserted: 0, skipped: 0, failed: [], warnings: [] };
    for (const mv of mock.INITIAL_STOCK_MOVEMENTS) {
      const partId = partIdByName.get(mv.partName);
      const occurredAt = parseBuddhist(mv.timestamp);
      const type = MOVEMENT_TYPE_MAP[mv.type];
      if (!partId || !type) {
        result.failed.push({
          key: mv.id,
          error: `${!partId ? `part "${mv.partName}" not found` : ''}${!type ? ` unknown type "${mv.type}"` : ''}`.trim(),
        });
        continue;
      }
      await attempt(client, result, mv.id, async () => {
        const existing = await client.query(
          `SELECT id FROM stock_movements
           WHERE part_id = $1 AND ref_doc = $2 AND movement_type = $3 AND occurred_at = $4 AND quantity_change = $5
           LIMIT 1`,
          [partId, mv.refDoc || null, type, occurredAt, mv.change]
        );
        if (existing.rowCount > 0) {
          result.skipped += 1;
          return;
        }
        await client.query(
          `INSERT INTO stock_movements (
             part_id, part_name, movement_type, quantity_change, balance_after,
             ref_doc, actor_id, actor_name, occurred_at
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            partId,
            mv.partName,
            type,
            mv.change,
            mv.balance,
            mv.refDoc || null,
            userIdByName.get(mv.actor) ?? null,
            mv.actor,
            occurredAt,
          ]
        );
        result.inserted += 1;
      });
    }
    report('stock_movements (INITIAL_STOCK_MOVEMENTS)', result);
  }

  // 6. material_requests
  {
    const result = { inserted: 0, skipped: 0, failed: [], warnings: [] };
    for (const mr of mock.INITIAL_MATERIAL_REQUESTS) {
      const ticketId = ticketIdByNo.get(mr.jobId);
      const partId = partIdByCode.get(mr.partCode);
      const status = MATERIAL_STATUS_MAP[mr.status];
      if (!ticketId || !partId || !status) {
        result.failed.push({
          key: mr.id,
          error: `${!ticketId ? `ticket "${mr.jobId}" not found` : ''}${!partId ? ` part "${mr.partCode}" not found` : ''}${!status ? ` unknown status "${mr.status}"` : ''}`.trim(),
        });
        continue;
      }
      await attempt(client, result, mr.id, async () => {
        const res = await client.query(
          `INSERT INTO material_requests (
             request_no, ticket_id, part_id, part_code, part_name, qty, unit,
             requester_id, requester_name, status, erp_doc_no, note, created_at
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT (request_no) DO NOTHING
           RETURNING id`,
          [
            mr.id,
            ticketId,
            partId,
            mr.partCode,
            mr.partName,
            mr.qty,
            mr.unit,
            userIdByName.get(mr.requester) ?? null,
            mr.requester,
            status,
            mr.erpDocNo && mr.erpDocNo !== '-' ? mr.erpDocNo : null,
            mr.note || null,
            parseBuddhist(mr.createdAt),
          ]
        );
        if (res.rowCount > 0) result.inserted += 1;
        else result.skipped += 1;
      });
    }
    report('material_requests (INITIAL_MATERIAL_REQUESTS)', result);
  }

  // 7. machine reliability -> assets + pm_plans (partial mapping)
  {
    const assetResult = { inserted: 0, skipped: 0, failed: [], warnings: [] };
    const pmResult = { inserted: 0, skipped: 0, failed: [], warnings: [] };
    for (const m of mock.MACHINE_RELIABILITY_DATA) {
      const assetCode = ASSET_CODE_BY_MOCK[m.id] ?? m.id;
      const locZone = ASSET_LOCATION_BY_CODE[assetCode];
      const locationId = locZone ? (masterByName.get(`location|${locZone.location}`) ?? null) : null;
      const zoneId = locZone ? (masterByName.get(`zone|${locZone.zone}`) ?? null) : null;
      const assetId = await attempt(client, assetResult, m.id, async () => {
        const res = await client.query(
          `INSERT INTO assets (asset_code, name, location_id, zone_id, is_active)
           VALUES ($1,$2,$3,$4,TRUE)
           ON CONFLICT (asset_code) DO NOTHING
           RETURNING id`,
          [assetCode, m.name, locationId, zoneId]
        );
        if (res.rowCount > 0) {
          assetResult.inserted += 1;
          return res.rows[0].id;
        }
        assetResult.skipped += 1;
        const existing = await client.query(`SELECT id FROM assets WHERE asset_code = $1`, [assetCode]);
        return existing.rows[0].id;
      });
      if (!assetId) continue;
      await attempt(client, pmResult, m.id, async () => {
        const planName = `แผน PM ${m.name}`;
        const existing = await client.query(
          `SELECT id FROM pm_plans WHERE asset_id = $1 AND plan_name = $2 LIMIT 1`,
          [assetId, planName]
        );
        if (existing.rowCount > 0) {
          pmResult.skipped += 1;
          return;
        }
        await client.query(
          `INSERT INTO pm_plans (asset_id, plan_name, frequency_days, checklist, is_active)
           VALUES ($1,$2,$3,$4,TRUE)`,
          [assetId, planName, m.pmIntervalDays, m.pmNote]
        );
        pmResult.inserted += 1;
      });
    }
    assetResult.warnings.push(
      'asset codes mapped from M-01..M-05 to CRN-A01/CRN-A02/CVY-C04/LFT-B02/DCK-D12'
    );
    assetResult.warnings.push(
      'mock subtitle linkage (linked/unlinked Machine Master) and derived metrics (breakdowns, closed, MTTR, MTBF, repeatCount) are computed from tickets in Intelligence page'
    );
    report('assets (MACHINE_RELIABILITY_DATA)', assetResult);
    report('pm_plans (MACHINE_RELIABILITY_DATA)', pmResult);

    // Link tickets to assets by closed-mock mapping
    const ticketAssetMap = [
      ['MC-2611-00215', 'CVY-C04'],
      ['MC-2612-00325', 'LFT-B02'],
      ['MC-2610-00142', 'DCK-D12'],
      ['MC-2612-00339', 'CVY-C04'],
    ];
    for (const [ticketNo, assetCode] of ticketAssetMap) {
      await client.query(
        `UPDATE tickets t
         SET asset_id = a.id, asset_code = a.asset_code
         FROM assets a
         WHERE t.ticket_no = $1 AND a.asset_code = $2`,
        [ticketNo, assetCode]
      );
    }
    await client.query(
      `UPDATE pm_plans SET next_due = CURRENT_DATE + ((id::int) * 5 - 10) WHERE next_due IS NULL`
    );
  }

  // 8. nas_tokens
  {
    const result = {
      inserted: 0,
      skipped: 0,
      failed: [],
      warnings: [
        'mock has no real token_hash/plaintext token -> synthetic sha256 placeholder inserted (token is not usable for auth)',
      ],
    };
    for (const t of mock.INITIAL_NAS_TOKENS) {
      const tokenHash = crypto
        .createHash('sha256')
        .update(`mock-import:${t.name}:${t.maskedToken}`)
        .digest('hex');
      await attempt(client, result, t.id, async () => {
        const res = await client.query(
          `INSERT INTO nas_tokens (name, token_hash, masked_token, status, last_used_at, revoked_at, created_at)
           VALUES ($1,$2,$3,'revoked',$4,now(),$5)
           ON CONFLICT (token_hash) DO NOTHING
           RETURNING id`,
          [
            t.name,
            tokenHash,
            t.maskedToken,
            parseBuddhist(t.lastUsed) || null,
            parseBuddhist(t.createdAt),
          ]
        );
        if (res.rowCount > 0) result.inserted += 1;
        else result.skipped += 1;
      });
    }
    report('nas_tokens (INITIAL_NAS_TOKENS)', result);
  }

  // 9. audit_logs extracted from settings-view.tsx
  {
    const result = { inserted: 0, skipped: 0, failed: [], warnings: [] };
    const src = await readFile(
      new URL('../../starter-next-ts/src/sections/maintenance-control/settings-view.tsx', import.meta.url),
      'utf8'
    );
    const block = src.match(/const AUDIT_LOGS = \[([\s\S]*?)\n\];/)?.[1] ?? '';
    const rowRe =
      /\{\s*date:\s*'([^']*)',\s*time:\s*'([^']*)',\s*actor:\s*'([^']*)',\s*action:\s*'([^']*)',\s*data:\s*'([^']*)',\s*detail:\s*'([^']*)'\s*\}/g;
    const rows = [...block.matchAll(rowRe)];
    result.warnings.push(
      `source is local const inside settings-view.tsx (not exported mock-data.ts); extracted ${rows.length} rows via regex`
    );
    for (const r of rows) {
      const [, date, time, actor, action, data, detail] = r;
      const occurredAt = parseBuddhist(`${date} ${time}`);
      const entity = data.match(/^([a-z_]+)\s*#(\d+)$/i);
      let detailJson = null;
      if (detail && detail !== '-') {
        try {
          detailJson = JSON.parse(detail);
        } catch {
          detailJson = { raw: detail };
        }
      }
      await attempt(client, result, `${date} ${time} ${action}`, async () => {
        const existing = await client.query(
          `SELECT id FROM audit_logs
           WHERE occurred_at = $1 AND actor_name = $2 AND action = $3
             AND COALESCE(entity_type,'') = $4 AND COALESCE(entity_id,'') = $5
           LIMIT 1`,
          [occurredAt, actor, action, entity?.[1] ?? '', entity?.[2] ?? '']
        );
        if (existing.rowCount > 0) {
          result.skipped += 1;
          return;
        }
        await client.query(
          `INSERT INTO audit_logs (occurred_at, actor_id, actor_name, action, entity_type, entity_id, detail)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            occurredAt,
            userIdByName.get(actor) ?? null,
            actor,
            action,
            entity?.[1] ?? null,
            entity?.[2] ?? null,
            detailJson,
          ]
        );
        result.inserted += 1;
      });
    }
    report('audit_logs (settings-view.tsx AUDIT_LOGS)', result);
  }

  await client.query('COMMIT');

  // Bootstrap admin password if it still has the placeholder hash
  const adminRes = await client.query(
    `SELECT id, password_hash FROM users WHERE employee_code = '0188402109' LIMIT 1`
  );
  if (adminRes.rowCount > 0 && adminRes.rows[0].password_hash.startsWith('!')) {
    const pwd = process.env.INITIAL_ADMIN_PASSWORD || 'Maintenance@2569';
    await client.query(
      `UPDATE users SET password_hash = $1, must_change_password = TRUE, updated_at = now() WHERE id = $2`,
      [hashInitialPassword(pwd), adminRes.rows[0].id]
    );
  }

  console.log('\n--- TABLE COUNTS ---');
  const tables = [
    'master_data',
    'users',
    'spare_parts',
    'tickets',
    'stock_movements',
    'material_requests',
    'assets',
    'pm_plans',
    'nas_tokens',
    'audit_logs',
  ];
  for (const table of tables) {
    const res = await client.query(`SELECT COUNT(*)::int AS n FROM ${table}`);
    console.log(`${table}: ${res.rows[0].n}`);
  }
} catch (err) {
  await client.query('ROLLBACK');
  console.error('FATAL:', err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}

import type {
  McUser,
  AuditLogItem,
  IntelligenceData,
  IntelligenceSummary,
  MachineReliability,
  MasterDataItem,
  SettingsAsset,
  SettingsPmPlan,
} from '../types';

import { query, withTransaction } from '../db/client';

import { audit } from '../shared/audit';
import { requireActor } from '../shared/auth-guard';
import { nextTicketNo } from '../shared/doc-number';
import { AppError, errText, type ActionResult } from '../shared/errors';
import { formatDateParts, parseLocalDateTime } from '../shared/format';

// ----------------------------------------------------------------------

export const MASTER_GROUP_TO_THAI: Record<string, string> = {
  location: 'สถานที่',
  zone: 'โซน',
  job_category: 'ประเภทงาน',
  issue_topic: 'หัวข้องาน',
  unit: 'หน่วยนับ',
  department: 'แผนก',
  position: 'ตำแหน่ง',
  section: 'ส่วนงาน',
  breakdown_group: 'กลุ่ม Breakdown',
  part_category: 'ประเภทอะไหล่',
};

export const MASTER_GROUP_FROM_THAI: Record<string, string> = {
  สถานที่: 'location',
  โซน: 'zone',
  ประเภทงาน: 'job_category',
  หัวข้องาน: 'issue_topic',
  หน่วยนับ: 'unit',
  แผนก: 'department',
  ตำแหน่ง: 'position',
  ส่วนงาน: 'section',
  'กลุ่ม Breakdown': 'breakdown_group',
  ประเภทอะไหล่: 'part_category',
};

export async function getMasterData(): Promise<MasterDataItem[]> {
  const res = await query<{
    id: number;
    group_code: string;
    code: string;
    name: string;
    parent_code: string | null;
    sort_order: number;
  }>(
    `SELECT m.id, m.group_code, m.code, m.name, p.code AS parent_code, m.sort_order
     FROM master_data m
     LEFT JOIN master_data p ON p.id = m.parent_id
     ORDER BY m.group_code, m.sort_order, m.code`
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    group: (MASTER_GROUP_TO_THAI[row.group_code] ?? row.group_code) as MasterDataItem['group'],
    code: row.code,
    name: row.name,
    parentCode: row.parent_code ?? '-',
    order: row.sort_order,
  }));
}

export async function getAssetsForSettings(): Promise<SettingsAsset[]> {
  const res = await query<{
    id: number;
    asset_code: string;
    name: string;
    model: string | null;
    serial_no: string | null;
    location_name: string | null;
    zone_name: string | null;
    warranty_end_text: string | null;
  }>(
    `SELECT a.id, a.asset_code, a.name, a.model, a.serial_no,
            loc.name AS location_name,
            z.name AS zone_name,
            to_char(a.warranty_end, 'YYYY-MM-DD') AS warranty_end_text
     FROM assets a
     LEFT JOIN master_data loc ON loc.id = a.location_id
     LEFT JOIN master_data z ON z.id = a.zone_id
     ORDER BY a.asset_code`
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    code: row.asset_code,
    name: row.name,
    model: row.model ?? '',
    serial: row.serial_no ?? '',
    location: row.location_name ?? '',
    zone: row.zone_name ?? '',
    warrantyEnd: row.warranty_end_text ?? '',
  }));
}

export async function getPmPlans(): Promise<SettingsPmPlan[]> {
  const res = await query<{
    id: number;
    plan_name: string;
    frequency_days: number;
    next_due_text: string | null;
    checklist: string | null;
    asset_code: string;
    asset_name: string;
  }>(
    `SELECT p.id, p.plan_name, p.frequency_days,
            to_char(p.next_due, 'YYYY-MM-DD') AS next_due_text,
            p.checklist, a.asset_code, a.name AS asset_name
     FROM pm_plans p
     JOIN assets a ON a.id = p.asset_id
     ORDER BY p.id`
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    asset: `${row.asset_code} · ${row.asset_name}`,
    name: row.plan_name,
    frequency: row.frequency_days,
    nextDue: row.next_due_text ?? '',
    checklist: row.checklist ?? '',
  }));
}

export async function getAuditLogs(): Promise<AuditLogItem[]> {
  const res = await query<{
    occurred_at: Date;
    actor_name: string;
    action: string;
    entity_type: string | null;
    entity_id: string | null;
    detail: unknown;
  }>(
    `SELECT occurred_at, actor_name, action, entity_type, entity_id, detail
     FROM audit_logs
     ORDER BY occurred_at DESC`
  );

  return res.rows.map((row) => {
    const { date, time } = formatDateParts(row.occurred_at);
    const data =
      row.entity_type && row.entity_id
        ? `${row.entity_type} #${row.entity_id}`
        : (row.entity_type ?? row.entity_id ?? '-');
    return {
      date,
      time,
      actor: row.actor_name,
      action: row.action,
      data,
      detail: row.detail ? JSON.stringify(row.detail) : '-',
    };
  });
}

export async function getAppSetting<T>(key: string, fallback: T): Promise<T> {
  const res = await query<{ value: T }>(`SELECT value FROM app_settings WHERE key = $1 LIMIT 1`, [key]);
  if (res.rowCount === 0) return fallback;
  return res.rows[0].value ?? fallback;
}

// ----------------------------------------------------------------------
// Maintenance Intelligence (computed from tickets + assets)
// ----------------------------------------------------------------------

export async function getIntelligenceData(): Promise<IntelligenceData> {
  const [machinesRes, summaryRes] = await Promise.all([
    query<{
      id: number;
      asset_code: string;
      name: string;
      location_name: string | null;
      zone_name: string | null;
      breakdowns: number;
      closed: number;
      mttr_hours: string | null;
      mtbf_hours: string | null;
      repeat_count: number;
      pm_frequency: number | null;
      pm_plan_name: string | null;
      pm_note: string | null;
    }>(
      `WITH ticket_base AS (
         SELECT t.id, t.asset_id, t.status, t.duration_hours, t.created_at,
                LAG(t.created_at) OVER (PARTITION BY t.asset_id ORDER BY t.created_at) AS prev_created_at
         FROM tickets t
         WHERE t.asset_id IS NOT NULL
       ),
       ticket_stats AS (
         SELECT asset_id,
                COUNT(*)::int AS breakdowns,
                COUNT(*) FILTER (WHERE status = 'closed')::int AS closed,
                AVG(duration_hours) FILTER (WHERE status = 'closed') AS mttr_hours,
                AVG(EXTRACT(EPOCH FROM (created_at - prev_created_at)) / 3600.0) AS mtbf_hours,
                COUNT(*) FILTER (
                  WHERE prev_created_at IS NOT NULL
                    AND created_at - prev_created_at <= INTERVAL '30 days'
                )::int AS repeat_count
         FROM ticket_base
         GROUP BY asset_id
       )
       SELECT a.id, a.asset_code, a.name,
              loc.name AS location_name, z.name AS zone_name,
              COALESCE(ts.breakdowns, 0)::int AS breakdowns,
              COALESCE(ts.closed, 0)::int AS closed,
              ts.mttr_hours, ts.mtbf_hours,
              COALESCE(ts.repeat_count, 0)::int AS repeat_count,
              pp.frequency_days AS pm_frequency,
              pp.plan_name AS pm_plan_name,
              pp.checklist AS pm_note
       FROM assets a
       LEFT JOIN master_data loc ON loc.id = a.location_id
       LEFT JOIN master_data z ON z.id = a.zone_id
       LEFT JOIN ticket_stats ts ON ts.asset_id = a.id
       LEFT JOIN LATERAL (
         SELECT p.frequency_days, p.plan_name, p.checklist
         FROM pm_plans p
         WHERE p.asset_id = a.id AND p.is_active
         ORDER BY p.next_due NULLS LAST, p.id
         LIMIT 1
       ) pp ON TRUE
       WHERE a.is_active
       ORDER BY a.asset_code`
    ),
    query<{
      breakdowns: number;
      linked_machines: number;
      avg_mttr: string | null;
    }>(
      `SELECT COUNT(*)::int AS breakdowns,
              COUNT(DISTINCT asset_id) FILTER (WHERE asset_id IS NOT NULL)::int AS linked_machines,
              AVG(duration_hours) FILTER (WHERE status = 'closed') AS avg_mttr
       FROM tickets`
    ),
  ]);

  const machines: MachineReliability[] = machinesRes.rows.map((row) => {
    const breakdowns = Number(row.breakdowns);
    const repeatCount = Number(row.repeat_count);
    const planFrequency = row.pm_frequency !== null ? Number(row.pm_frequency) : null;
    const suggestedInterval =
      planFrequency !== null
        ? repeatCount >= 2
          ? Math.min(planFrequency, 14)
          : planFrequency
        : repeatCount > 0
          ? 14
          : 30;
    const locationText = [row.location_name, row.zone_name].filter(Boolean).join(' · ');
    const planNote = row.pm_note?.trim();
    const computedNote =
      repeatCount > 0
        ? `พบ Breakdown ${breakdowns} ครั้ง และเกิดซ้ำ ${repeatCount} ครั้ง ควรเพิ่มความถี่ PM`
        : breakdowns > 0
          ? `พบ Breakdown ${breakdowns} ครั้ง ยังไม่พบรายการซ้ำ`
          : 'ยังไม่มีประวัติ Breakdown';
    const pmNote = planNote
      ? `${computedNote} · แผน: ${row.pm_plan_name ?? 'PM'} — ${planNote}`
      : computedNote;

    return {
      id: row.asset_code,
      name: row.name,
      subtitle: [row.asset_code, locationText].filter(Boolean).join(' · ') || 'ยังไม่ผูกสถานที่',
      breakdowns,
      closed: Number(row.closed),
      mttrHours: row.mttr_hours !== null ? Number(row.mttr_hours) : 0,
      mtbfHours: row.mtbf_hours !== null ? Number(row.mtbf_hours) : null,
      repeatCount,
      pmIntervalDays: suggestedInterval,
      pmNote,
    };
  });

  const summaryRow = summaryRes.rows[0];
  const summary: IntelligenceSummary = {
    breakdowns: Number(summaryRow?.breakdowns ?? 0),
    linkedMachines: Number(summaryRow?.linked_machines ?? 0),
    repeatBreakdowns: machines.filter((m) => m.breakdowns >= 2).length,
    avgMttrHours: summaryRow?.avg_mttr !== null && summaryRow?.avg_mttr !== undefined ? Number(summaryRow.avg_mttr) : 0,
  };

  return { machines, summary };
}


// ----------------------------------------------------------------------
// Settings actions (moved from actions.ts)
// ----------------------------------------------------------------------

export async function createMasterData(user: McUser | null, payload: {
  group: string;
  code: string;
  name: string;
  parentId?: string;
  parentCode?: string;
  order?: number;
}): Promise<ActionResult<{ item: MasterDataItem }>> {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const groupCode = MASTER_GROUP_FROM_THAI[payload.group];
    if (!groupCode) return { ok: false, error: 'หมวดไม่ถูกต้อง' };
    const code = payload.code.trim();
    const name = payload.name.trim();
    if (!code || !name) return { ok: false, error: 'กรุณากรอกรหัสและชื่อ' };

    let parentId: number | null = null;
    let parentCode = '-';
    const parentIdRaw = (payload.parentId ?? '').trim();
    const parentCodeRaw = (payload.parentCode ?? '').trim();
    if (parentIdRaw && parentIdRaw !== '-') {
      const parentRes = await query<{ id: number; code: string }>(
        `SELECT id, code FROM master_data WHERE id = $1 AND group_code = $2 LIMIT 1`,
        [Number(parentIdRaw), groupCode]
      );
      if (parentRes.rowCount === 0) return { ok: false, error: 'ไม่พบรหัสแม่ที่เลือก' };
      parentId = parentRes.rows[0].id;
      parentCode = parentRes.rows[0].code;
    } else if (parentCodeRaw && parentCodeRaw !== '-') {
      const parentRes = await query<{ id: number; code: string }>(
        `SELECT id, code FROM master_data WHERE group_code = $1 AND code = $2 LIMIT 1`,
        [groupCode, parentCodeRaw]
      );
      if (parentRes.rowCount === 0) return { ok: false, error: `ไม่พบรหัสแม่ ${parentCodeRaw}` };
      parentId = parentRes.rows[0].id;
      parentCode = parentRes.rows[0].code;
    }

    const order = Number.isFinite(Number(payload.order)) ? Number(payload.order) : 0;
    const res = await query<{ id: number }>(
      `INSERT INTO master_data (group_code, code, name, parent_id, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (group_code, code) DO NOTHING
       RETURNING id`,
      [groupCode, code, name, parentId, order]
    );
    if (res.rowCount === 0) return { ok: false, error: 'รหัสนี้มีอยู่ในหมวดแล้ว' };

    const item: MasterDataItem = {
      id: String(res.rows[0].id),
      group: (MASTER_GROUP_TO_THAI[groupCode] ?? payload.group) as MasterDataItem['group'],
      code,
      name,
      parentCode,
      order,
    };
    await audit(null, actorUser, 'master_data.create', 'master_data', code, { groupCode, name, parentCode });
    return { ok: true, item };
  } catch (err) {
    return { ok: false, error: errText(err, 'บันทึกข้อมูลกลางไม่สำเร็จ') };
  }
}

export async function createAsset(user: McUser | null, payload: {
  code: string;
  name: string;
  model?: string;
  serial?: string;
  location?: string;
  zone?: string;
  locationId?: string;
  zoneId?: string;
  warrantyEnd?: string;
}): Promise<ActionResult<{ item: SettingsAsset }>> {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false, error: actor.error };
    const actorUser = actor.user;

    const code = payload.code.trim();
    const name = payload.name.trim();
    if (!code || !name) return { ok: false, error: 'กรุณากรอกรหัสทรัพย์สินและชื่ออุปกรณ์' };

    let locationId: number | null = null;
    let locationName = '';
    const locIdRaw = (payload.locationId ?? '').trim();
    const locText = (payload.location ?? '').trim();
    if (locIdRaw) {
      const locRes = await query<{ id: number; name: string }>(
        `SELECT id, name FROM master_data WHERE id = $1 AND group_code = 'location' AND is_active LIMIT 1`,
        [Number(locIdRaw)]
      );
      if (locRes.rowCount === 0) return { ok: false, error: 'ไม่พบสถานที่ที่เลือก' };
      locationId = locRes.rows[0].id;
      locationName = locRes.rows[0].name;
    } else if (locText) {
      const existingLoc = await query<{ id: number; name: string }>(
        `SELECT id, name FROM master_data
         WHERE group_code = 'location' AND name = $1 AND is_active
         ORDER BY id LIMIT 1`,
        [locText]
      );
      if (existingLoc.rows.length > 0) {
        locationId = existingLoc.rows[0].id;
        locationName = existingLoc.rows[0].name;
      } else {
        const newLoc = await query<{ id: number; name: string }>(
          `INSERT INTO master_data (group_code, code, name, sort_order)
           VALUES ('location', $1, $2, 0)
           ON CONFLICT (group_code, code) DO UPDATE SET name = EXCLUDED.name
           RETURNING id, name`,
          [locText.slice(0, 50), locText]
        );
        locationId = newLoc.rows[0].id;
        locationName = newLoc.rows[0].name;
      }
    }

    let zoneId: number | null = null;
    let zoneName = '';
    const zoneIdRaw = (payload.zoneId ?? '').trim();
    const zoneText = (payload.zone ?? '').trim();
    if (zoneIdRaw) {
      const zoneRes = await query<{ id: number; name: string }>(
        `SELECT id, name FROM master_data WHERE id = $1 AND group_code = 'zone' AND is_active LIMIT 1`,
        [Number(zoneIdRaw)]
      );
      if (zoneRes.rowCount === 0) return { ok: false, error: 'ไม่พบโซนที่เลือก' };
      zoneId = zoneRes.rows[0].id;
      zoneName = zoneRes.rows[0].name;
    } else if (zoneText) {
      const existingZone = await query<{ id: number; name: string }>(
        `SELECT id, name FROM master_data
         WHERE group_code = 'zone' AND name = $1 AND is_active
         ORDER BY id LIMIT 1`,
        [zoneText]
      );
      if (existingZone.rows.length > 0) {
        zoneId = existingZone.rows[0].id;
        zoneName = existingZone.rows[0].name;
      } else {
        const newZone = await query<{ id: number; name: string }>(
          `INSERT INTO master_data (group_code, code, name, sort_order)
           VALUES ('zone', $1, $2, 0)
           ON CONFLICT (group_code, code) DO UPDATE SET name = EXCLUDED.name
           RETURNING id, name`,
          [zoneText.slice(0, 50), zoneText]
        );
        zoneId = newZone.rows[0].id;
        zoneName = newZone.rows[0].name;
      }
    }

    const warrantyEnd = (payload.warrantyEnd ?? '').trim();
    if (warrantyEnd && !/^\d{4}-\d{2}-\d{2}$/.test(warrantyEnd)) {
      return { ok: false, error: 'วันที่สิ้นสุดประกันไม่ถูกต้อง' };
    }

    const res = await query<{ id: number }>(
      `INSERT INTO assets (asset_code, name, model, serial_no, location_id, zone_id, warranty_end)
       VALUES ($1, $2, NULLIF($3, ''), NULLIF($4, ''), $5, $6, NULLIF($7, '')::date)
       ON CONFLICT (asset_code) DO NOTHING
       RETURNING id`,
      [
        code,
        name,
        (payload.model ?? '').trim(),
        (payload.serial ?? '').trim(),
        locationId,
        zoneId,
        warrantyEnd,
      ]
    );
    if (res.rowCount === 0) return { ok: false, error: 'รหัสทรัพย์สินนี้มีอยู่แล้ว' };

    const item: SettingsAsset = {
      id: String(res.rows[0].id),
      code,
      name,
      model: (payload.model ?? '').trim(),
      serial: (payload.serial ?? '').trim(),
      location: locationName,
      zone: zoneName,
      warrantyEnd,
    };
    await audit(null, actorUser, 'asset.create', 'asset', code, {
      locationId,
      zoneId,
      model: item.model || null,
      serial: item.serial || null,
    });
    return { ok: true, item };
  } catch (err) {
    return { ok: false, error: errText(err, 'บันทึกอุปกรณ์ไม่สำเร็จ') };
  }
}

export async function createPmPlan(user: McUser | null, payload: {
  assetId: string;
  name: string;
  frequency: number;
  nextDue?: string;
  checklist?: string;
}): Promise<ActionResult<{ item: SettingsPmPlan }>> {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false, error: actor.error };
    const actorUser = actor.user;

    if (!payload.assetId) return { ok: false, error: 'กรุณาเลือกอุปกรณ์' };
    const name = payload.name.trim();
    if (!name) return { ok: false, error: 'กรุณากรอกชื่อแผน' };
    const frequency = Math.floor(Number(payload.frequency));
    if (!Number.isFinite(frequency) || frequency <= 0) {
      return { ok: false, error: 'ความถี่ต้องมากกว่า 0 วัน' };
    }
    const assetRes = await query<{ id: number; asset_code: string; name: string }>(
      `SELECT id, asset_code, name FROM assets WHERE id = $1 LIMIT 1`,
      [Number(payload.assetId)]
    );
    if (assetRes.rowCount === 0) return { ok: false, error: 'ไม่พบอุปกรณ์ที่เลือก' };
    const asset = assetRes.rows[0];
    const nextDue = (payload.nextDue ?? '').trim();
    const checklist = (payload.checklist ?? '').trim();
    const res = await query<{ id: number; next_due_text: string | null }>(
      `INSERT INTO pm_plans (asset_id, plan_name, frequency_days, next_due, checklist, created_by)
       VALUES ($1, $2, $3, NULLIF($4, '')::date, NULLIF($5, ''), $6)
       RETURNING id, to_char(next_due, 'YYYY-MM-DD') AS next_due_text`,
      [asset.id, name, frequency, nextDue, checklist, actorUser.id]
    );
    const item: SettingsPmPlan = {
      id: String(res.rows[0].id),
      asset: `${asset.asset_code} · ${asset.name}`,
      name,
      frequency,
      nextDue: res.rows[0].next_due_text ?? '',
      checklist,
    };
    await audit(null, actorUser, 'pm_plan.create', 'pm_plan', item.id, { assetCode: asset.asset_code, name, frequency });
    return { ok: true, item };
  } catch (err) {
    return { ok: false, error: errText(err, 'บันทึกแผน PM ไม่สำเร็จ') };
  }
}

export async function generateDuePmTickets(user: McUser | null) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const created = await withTransaction(async (client) => {
      const plansRes = await client.query<{
        id: number;
        asset_id: number;
        plan_name: string;
        frequency_days: number;
        next_due: Date;
        checklist: string | null;
        asset_code: string;
        asset_name: string;
        zone_id: number | null;
        location_name: string | null;
      }>(
        `SELECT p.id, p.asset_id, p.plan_name, p.frequency_days, p.next_due, p.checklist,
                a.asset_code, a.name AS asset_name, a.zone_id, loc.name AS location_name
         FROM pm_plans p
         JOIN assets a ON a.id = p.asset_id
         LEFT JOIN master_data loc ON loc.id = a.location_id
         WHERE p.is_active AND p.next_due IS NOT NULL AND p.next_due <= CURRENT_DATE
         ORDER BY p.id
         FOR UPDATE OF p`
      );

      const catRes = await client.query<{ id: number; code: string; name: string }>(
        `SELECT id, code, name FROM master_data
         WHERE group_code = 'job_category' AND is_active
         ORDER BY CASE WHEN code = 'JOB-PM-ASRS' THEN 0 ELSE 1 END, sort_order, code
         LIMIT 1`
      );
      if (catRes.rowCount === 0) throw new AppError('ไม่พบประเภทงานสำหรับใบงาน PM');
      const category = catRes.rows[0];

      let sectionId = actorUser.sectionId;
      if (sectionId === null) {
        const secRes = await client.query<{ id: number }>(
          `SELECT id FROM master_data WHERE group_code = 'section' AND is_active ORDER BY sort_order, code LIMIT 1`
        );
        sectionId = secRes.rows[0]?.id ?? null;
      }

      const queueRes = await client.query<{ next_queue: number }>(
        `SELECT COALESCE(MAX(queue_no), 0)::int + 1 AS next_queue
         FROM tickets
         WHERE status NOT IN ('closed', 'cancelled')`
      );
      let nextQueue = Number(queueRes.rows[0]?.next_queue ?? 1);

      const out: {
        ticketNo: string;
        planId: string;
        planName: string;
        asset: string;
        nextDue: string;
      }[] = [];

      for (const plan of plansRes.rows) {
        const ticketNo = await nextTicketNo(client);
        const issue = `งาน PM ตามแผน: ${plan.plan_name}${plan.checklist ? ` — ${plan.checklist}` : ''}`;
        const categoryShort = CATEGORY_SHORT_BY_CODE[category.code] ?? category.name.slice(0, 2);

        const inserted = await client.query<{ id: number }>(
          `INSERT INTO tickets (
             ticket_no, queue_no, reporter_id, reporter_name, reporter_dept, reporter_phone,
             section_id, category_id, category_short, issue, device_name, location,
             zone_id, asset_id, asset_code, urgency, status, source, pm_plan_id, created_by
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'normal', 'waiting', 'pm', $16, $3)
           RETURNING id`,
          [
            ticketNo,
            nextQueue,
            actorUser.id,
            actorUser.fullName,
            actorUser.department,
            actorUser.phone,
            sectionId,
            category.id,
            categoryShort,
            issue,
            plan.asset_name,
            plan.location_name,
            plan.zone_id,
            plan.asset_id,
            plan.asset_code,
            plan.id,
          ]
        );
        nextQueue += 1;

        await client.query(
          `INSERT INTO ticket_status_history (ticket_id, from_status, to_status, changed_by, changed_by_name, note)
           VALUES ($1, NULL, 'waiting', $2, $3, $4)`,
          [inserted.rows[0].id, actorUser.id, actorUser.fullName, `สร้างจากแผน PM #${plan.id}`]
        );

        const updRes = await client.query<{ next_due_text: string }>(
          `UPDATE pm_plans p
           SET next_due = (
                 SELECT gs::date
                 FROM generate_series(
                   p.next_due::timestamp,
                   (CURRENT_DATE + p.frequency_days + 1)::timestamp,
                   make_interval(days => p.frequency_days)
                 ) AS gs
                 WHERE gs::date > CURRENT_DATE
                 ORDER BY gs
                 LIMIT 1
               ),
               updated_at = now()
           WHERE p.id = $1
           RETURNING to_char(next_due, 'YYYY-MM-DD') AS next_due_text`,
          [plan.id]
        );

        out.push({
          ticketNo,
          planId: String(plan.id),
          planName: plan.plan_name,
          asset: `${plan.asset_code} · ${plan.asset_name}`,
          nextDue: updRes.rows[0]?.next_due_text ?? '',
        });
      }

      if (out.length > 0) {
        await client.query(
          `INSERT INTO notifications (user_id, title, message, type, ref_type)
           VALUES (NULL, 'สร้างใบงาน PM อัตโนมัติ', $1, 'pm_generated', 'ticket')`,
          [`สร้างใบงาน PM ${out.length} ใบงาน: ${out.map((o) => o.ticketNo).join(', ')}`]
        );
        await audit(client, actorUser, 'pm.generate_tickets', 'pm_plan', null, {
          count: out.length,
          ticketNos: out.map((o) => o.ticketNo),
        });
      }

      return out;
    });

    return { ok: true as const, created, count: created.length };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'สร้างใบงาน PM ไม่สำเร็จ') };
  }
}

export async function saveManpowerSettings(user: McUser | null, payload: { techCount: number; asrsCount: number }) {
  try {
    const actor = requireActor(user, ['supervisor', 'admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;
    const techCount = Math.floor(Number(payload.techCount));
    const asrsCount = Math.floor(Number(payload.asrsCount));
    if (!Number.isFinite(techCount) || techCount < 1 || techCount > 99) {
      return { ok: false as const, error: 'จำนวนกำลังพลเทคนิคซ่อมบำรุงไม่ถูกต้อง' };
    }
    if (!Number.isFinite(asrsCount) || asrsCount < 1 || asrsCount > 99) {
      return { ok: false as const, error: 'จำนวนกำลังพล Support ASRS ไม่ถูกต้อง' };
    }
    await query(
      `INSERT INTO app_settings (key, value, description, updated_by, updated_at)
       VALUES ('manpower', $1::jsonb, 'จำนวนกำลังพลสำหรับคำนวณรายงาน', $2, now())
       ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [JSON.stringify({ techCount, asrsCount }), actorUser.id]
    );
    await audit(null, actorUser, 'settings.manpower_update', 'app_settings', 'manpower', {
      techCount,
      asrsCount,
    });
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกกำลังพลไม่สำเร็จ') };
  }
}

export async function saveLineReportSnapshot(user: McUser | null, payload: {
  content: string;
  periodType: string;
  periodFrom?: string;
  periodTo?: string;
  section?: string;
  filters?: Record<string, unknown>;
}) {
  try {
    const actor = requireActor(user);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const content = payload.content.trim();
    if (!content) return { ok: false as const, error: 'ข้อความรายงานว่างเปล่า' };
    if (content.length > 50000) return { ok: false as const, error: 'ข้อความรายงานยาวเกินกำหนด' };

    let sectionId: number | null = null;
    const section = (payload.section ?? '').trim();
    if (section === 'maint' || section === 'asrs') {
      const code = section === 'maint' ? 'SEC-MAINT' : 'SEC-ASRS';
      const secRes = await query<{ id: number }>(
        `SELECT id FROM master_data WHERE group_code = 'section' AND code = $1 LIMIT 1`,
        [code]
      );
      sectionId = secRes.rows[0] ? Number(secRes.rows[0].id) : null;
    }

    const from = /^\d{4}-\d{2}-\d{2}$/.test(payload.periodFrom ?? '') ? payload.periodFrom : null;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(payload.periodTo ?? '') ? payload.periodTo : null;

    const res = await query<{ id: number }>(
      `INSERT INTO report_snapshots (
         report_type, period_type, period_from, period_to, section_id, filters, content, generated_by
       )
       VALUES ('line_summary', $1, $2::date, $3::date, $4, $5::jsonb, $6, $7)
       RETURNING id`,
      [
        payload.periodType || null,
        from,
        to,
        sectionId,
        JSON.stringify(payload.filters ?? {}),
        content,
        actor.user.id,
      ]
    );
    await audit(null, actor.user, 'report_snapshot.create', 'report_snapshot', res.rows[0].id, {
      reportType: 'line_summary',
      periodType: payload.periodType,
    });
    return { ok: true as const, snapshotId: String(res.rows[0].id) };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกข้อความรายงานไม่สำเร็จ') };
  }
}

// ----------------------------------------------------------------------
// Backup / NAS tokens
// ----------------------------------------------------------------------



// ----------------------------------------------------------------------
// Settings constants (moved from actions.ts)
// ----------------------------------------------------------------------

const CATEGORY_SHORT_BY_CODE: Record<string, string> = {
  'JOB-EL': 'ไฟ',
  'JOB-IT': 'ไอ',
  'JOB-GEN': 'ซ่',
  'JOB-UTIL': 'สา',
  'JOB-ASRS': 'AS',
  'JOB-PM-ASRS': 'PM',
};

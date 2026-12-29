import { beforeAll, expect, test } from 'bun:test';

import { call, fail, row, rows, signedIn, steady, whileInsertsFail, type Session } from './support';

let admin: Session;
beforeAll(async () => {
  admin = await signedIn('G-ADMIN', 'admin');
});

const post = async (path: string, body?: unknown) => (await call(admin, 'POST', path, body)).body;

test('master data, with a parent given by code or id', async () => {
  const zone = { group: 'โซน', code: 'Z-NEW', name: 'โซนใหม่', order: 9 };
  const created = await post('/api/master-data', { ...zone, parentCode: 'ZONE-A' });
  expect(created).toEqual({
    ok: true,
    item: { id: expect.any(String), group: 'โซน', code: 'Z-NEW', name: 'โซนใหม่', parentCode: 'ZONE-A', order: 9 },
  });
  const listed = (await call(admin, 'GET', '/api/master-data')).body.find((m: any) => m.code === 'Z-NEW');
  expect(listed).toEqual(created.item);
  expect((await post('/api/master-data', { ...zone, code: 'Z-SUB', parentId: created.item.id })).item.parentCode).toBe('Z-NEW');

  expect(await post('/api/master-data', zone)).toEqual(fail('รหัสนี้มีอยู่ในหมวดแล้ว'));
  expect(await post('/api/master-data', { ...zone, group: 'อื่น' })).toEqual(fail('หมวดไม่ถูกต้อง'));
  expect(await post('/api/master-data', { ...zone, name: ' ' })).toEqual(fail('กรุณากรอกรหัสและชื่อ'));
  expect(await post('/api/master-data', { ...zone, code: 'Z-3', parentCode: 'NOPE' })).toEqual(fail('ไม่พบรหัสแม่ NOPE'));
  expect(await post('/api/master-data', { ...zone, code: 'Z-3', parentId: '999999' })).toEqual(fail('ไม่พบรหัสแม่ที่เลือก'));
});

test('assets, creating a new location from free text once', async () => {
  const asset = { code: 'AST-1', name: 'ปั๊มน้ำ', model: 'M1', serial: 'S1', location: 'ห้องปั๊ม', zone: 'โซน A', warrantyEnd: '2027-01-31' };
  const created = await post('/api/assets', asset);
  expect(created).toEqual({ ok: true, item: { id: expect.any(String), ...asset } });
  await post('/api/assets', { ...asset, code: 'AST-2' });
  expect(await rows(`SELECT group_code FROM master_data WHERE name IN ('ห้องปั๊ม', 'โซน A')`)).toHaveLength(2);
  expect((await call(admin, 'GET', '/api/assets')).body.find((a: any) => a.code === 'AST-1')).toEqual(created.item);

  expect(await post('/api/assets', asset)).toEqual(fail('รหัสทรัพย์สินนี้มีอยู่แล้ว'));
  expect(await post('/api/assets', { ...asset, name: '' })).toEqual(fail('กรุณากรอกรหัสทรัพย์สินและชื่ออุปกรณ์'));
  expect(await post('/api/assets', { ...asset, code: 'AST-3', warrantyEnd: '31/01/2027' })).toEqual(fail('วันที่สิ้นสุดประกันไม่ถูกต้อง'));
  expect(await post('/api/assets', { ...asset, code: 'AST-3', locationId: '999999' })).toEqual(fail('ไม่พบสถานที่ที่เลือก'));
});

test('PM plans', async () => {
  const asset = await row(`SELECT id, asset_code, name FROM assets ORDER BY id LIMIT 1`);
  const plan = { assetId: asset.id, name: 'ตรวจเดือน', frequency: 30, nextDue: '2030-01-15', checklist: 'หล่อลื่น' };
  const created = await post('/api/pm-plans', plan);
  expect(created).toEqual({
    ok: true,
    item: {
      id: expect.any(String),
      asset: `${asset.asset_code} · ${asset.name}`,
      name: 'ตรวจเดือน',
      frequency: 30,
      nextDue: '2030-01-15',
      checklist: 'หล่อลื่น',
    },
  });
  expect((await call(admin, 'GET', '/api/pm-plans')).body).toContainEqual(created.item);

  expect(await post('/api/pm-plans', { ...plan, assetId: '' })).toEqual(fail('กรุณาเลือกอุปกรณ์'));
  expect(await post('/api/pm-plans', { ...plan, assetId: '999999' })).toEqual(fail('ไม่พบอุปกรณ์ที่เลือก'));
  expect(await post('/api/pm-plans', { ...plan, name: '' })).toEqual(fail('กรุณากรอกชื่อแผน'));
  expect(await post('/api/pm-plans', { ...plan, frequency: 0 })).toEqual(fail('ความถี่ต้องมากกว่า 0 วัน'));
});

test('a machine cannot have the same PM plan twice, not even when both are sent at once', async () => {
  const [one, two] = await rows(`SELECT id FROM assets ORDER BY id LIMIT 2`);
  const plan = { assetId: one.id, name: 'Monthly Check', frequency: 30, nextDue: '2030-01-15', checklist: '' };
  const taken = fail('อุปกรณ์นี้มีแผน PM ชื่อนี้อยู่แล้ว');

  const answers = await Promise.all([1, 2, 3, 4].map(() => post('/api/pm-plans', plan)));
  expect(answers.filter((answer) => answer.ok)).toHaveLength(1);
  expect(answers.filter((answer) => !answer.ok)).toEqual([taken, taken, taken]);
  expect(await rows(`SELECT id FROM pm_plans WHERE plan_name = 'Monthly Check'`)).toHaveLength(1);

  // Other dates or letter case do not make it another plan; another machine or name does.
  expect(await post('/api/pm-plans', { ...plan, name: ' monthly check ', frequency: 7, nextDue: '' })).toEqual(taken);
  expect((await post('/api/pm-plans', { ...plan, assetId: two.id })).ok).toBe(true);
  expect((await post('/api/pm-plans', { ...plan, name: 'Yearly Check' })).ok).toBe(true);

  // A plan that is switched off no longer stands in the way.
  await rows(`UPDATE pm_plans SET is_active = false WHERE asset_id = $1 AND plan_name = 'Monthly Check'`, [one.id]);
  expect((await post('/api/pm-plans', plan)).ok).toBe(true);
});

test('due PM plans become tickets once, and the next date moves past today', async () => {
  await rows(`UPDATE pm_plans SET next_due = NULL`);
  const [late, today] = await rows(
    `INSERT INTO pm_plans (asset_id, plan_name, frequency_days, next_due, checklist)
     SELECT id, v.name, 7, CURRENT_DATE - v.late, 'ตรวจ' FROM (SELECT id FROM assets ORDER BY id LIMIT 1) a,
       (VALUES ('PM-LATE', 10), ('PM-TODAY', 0), ('PM-FUTURE', -1)) AS v(name, late)
     RETURNING id, to_char(CURRENT_DATE + 4, 'YYYY-MM-DD') AS in4, to_char(CURRENT_DATE + 7, 'YYYY-MM-DD') AS in7`
  );

  await whileInsertsFail('ticket_status_history', async () => {
    expect((await post('/api/pm-plans/generate-due')).ok).toBe(false);
  });

  const res = await post('/api/pm-plans/generate-due');
  expect(res).toMatchObject({
    ok: true,
    count: 2,
    created: [
      { planId: late.id, planName: 'PM-LATE', nextDue: late.in4 },
      { planId: today.id, planName: 'PM-TODAY', nextDue: today.in7 },
    ],
  });
  expect(
    await row(
      `SELECT status::text AS status, source, urgency::text AS urgency, issue, pm_plan_id, category_short, reporter_name
       FROM tickets WHERE ticket_no = $1`,
      [res.created[0].ticketNo]
    )
  ).toEqual({
    status: 'waiting',
    source: 'pm',
    urgency: 'normal',
    issue: 'งาน PM ตามแผน: PM-LATE — ตรวจ',
    pm_plan_id: late.id,
    category_short: 'PM',
    reporter_name: 'G-ADMIN',
  });
  expect(await post('/api/pm-plans/generate-due')).toEqual({ ok: true, created: [], count: 0 });
});

test('manpower', async () => {
  const save = async (body: unknown) => (await call(admin, 'PUT', '/api/settings/manpower', body)).body;
  expect(await save({ techCount: 4, asrsCount: 2 })).toEqual({ ok: true });
  expect(await save({ techCount: 6, asrsCount: 3 })).toEqual({ ok: true });
  expect((await call(admin, 'GET', '/api/settings/app?key=manpower')).body).toEqual({ techCount: 6, asrsCount: 3 });
  expect(await save({ techCount: 0, asrsCount: 3 })).toEqual(fail('จำนวนกำลังพลเทคนิคซ่อมบำรุงไม่ถูกต้อง'));
  expect(await save({ techCount: 1, asrsCount: 100 })).toEqual(fail('จำนวนกำลังพล Support ASRS ไม่ถูกต้อง'));
});

test('LINE report snapshot', async () => {
  const body = { content: ' สรุป ', periodType: 'monthly', periodFrom: '2026-12-01', periodTo: 'bad', section: 'asrs', filters: { a: 1 } };
  const res = await post('/api/reports/line-snapshot', body);
  expect(res).toEqual({ ok: true, snapshotId: expect.any(String) });
  expect(
    await row(
      `SELECT r.period_type, to_char(r.period_from, 'YYYY-MM-DD') AS period_from, r.period_to, m.code AS section, r.filters, r.content
       FROM report_snapshots r JOIN master_data m ON m.id = r.section_id WHERE r.id = $1`,
      [res.snapshotId]
    )
  ).toEqual({ period_type: 'monthly', period_from: '2026-12-01', period_to: null, section: 'SEC-ASRS', filters: { a: 1 }, content: 'สรุป' });
  expect(await post('/api/reports/line-snapshot', { content: ' ' })).toEqual(fail('ข้อความรายงานว่างเปล่า'));
  expect(await post('/api/reports/line-snapshot', { content: 'x'.repeat(50001) })).toEqual(fail('ข้อความรายงานยาวเกินกำหนด'));
});

test('every action leaves the same records behind', async () => {
  const since = await row(`SELECT (SELECT max(id) FROM audit_logs) AS audit, (SELECT max(id) FROM notifications) AS notes, (SELECT max(id) FROM tickets) AS tickets`);
  await rows(`UPDATE pm_plans SET next_due = NULL`);
  const zone = (await post('/api/master-data', { group: 'โซน', code: 'TR-Z', name: 'โซนเทส', parentId: '-', order: 'x' })).item;
  const place = { location: 'ที่ใหม่ของเทส', zoneId: zone.id };
  const asset = (await post('/api/assets', { code: 'TR-AST', name: 'เครื่องเทส', model: ' ', serial: 'SN', ...place })).item;
  await post('/api/assets', { code: 'TR-AST2', name: 'เครื่องเทส 2', zone: 'โซนที่พิมพ์เอง' });
  await post('/api/pm-plans', { assetId: asset.id, name: 'แผนเทส', frequency: 7.9, nextDue: '2026-01-01' });
  const made = await post('/api/pm-plans/generate-due');
  await call(admin, 'PUT', '/api/settings/manpower', { techCount: '7', asrsCount: 2.5 });
  await post('/api/reports/line-snapshot', { content: 'ข้อความ', periodType: '', section: 'maint' });

  expect(
    steady(
      {
        audit: await rows(
          `SELECT actor_name, action, entity_type, CASE WHEN entity_type IN ('pm_plan', 'report_snapshot') THEN NULL ELSE entity_id END AS entity_id,
                  detail - 'locationId' - 'zoneId' AS detail
           FROM audit_logs WHERE id > $1 ORDER BY id`,
          [since.audit]
        ),
        notifications: await rows(`SELECT user_id, title, message, type, ref_type, ref_id FROM notifications WHERE id > $1 ORDER BY id`, [since.notes]),
        tickets: await rows(
          `SELECT reporter_name, reporter_dept, reporter_phone, section_id, category_id, category_short, issue, device_name, location,
                  zone_id IS NOT NULL AS has_zone, asset_code, urgency::text, status::text, source, technician_id, created_by IS NOT NULL AS has_creator
           FROM tickets WHERE id > $1 ORDER BY id`,
          [since.tickets]
        ),
        history: await rows(
          `SELECT from_status::text, to_status::text, changed_by_name, regexp_replace(note, '#\\d+', '#ID') AS note
           FROM ticket_status_history WHERE ticket_id > $1 ORDER BY id`,
          [since.tickets]
        ),
        masterData: await rows(
          `SELECT group_code, code, name, parent_id, sort_order, is_active FROM master_data
           WHERE code = 'TR-Z' OR name IN ('ที่ใหม่ของเทส', 'โซนที่พิมพ์เอง') ORDER BY id`
        ),
        setting: await row(`SELECT key, value, description FROM app_settings WHERE key = 'manpower'`),
        report: await row(`SELECT report_type::text, period_type, period_from, period_to, section_id, filters, content FROM report_snapshots ORDER BY id DESC LIMIT 1`),
      },
      { [made.created[0].ticketNo.slice(-5)]: 'TICKET' }
    )
  ).toMatchSnapshot();
});

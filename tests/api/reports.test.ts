// The ticket reports, on the seeded tickets plus a few made here.
import { beforeAll, expect, test } from 'bun:test';

import { bangkokToday } from '../../src/shared/format';
import { ALL_BRANCHES } from '../../src/modules/inventory/branches';
import { call, row, rows, signedIn, type Session } from './support';

let user: Session;
let tickets: any[];

const get = async (path: string) => {
  const res = await call(user, 'GET', path);
  expect(res.status).toBe(200);
  return res.body;
};
const count = async (where: string) =>
  Number((await row(`SELECT count(*)::int AS n FROM tickets WHERE ${where}`)).n);

beforeAll(async () => {
  user = await signedIn('REPORTS', 'supervisor');
  // One ticket reported and closed just now, so "today" is never empty.
  await rows(
    `INSERT INTO tickets (ticket_no, reporter_name, category_short, issue, status, created_at, closed_at, parts_cost, vat_cost, extra_cost)
     VALUES ('MT-TODAY', 'ผู้ทดสอบ', 'ซ่', 'ทดสอบรายงาน', 'closed', now(), now(), 100, 7, 50)`
  );
  await rows(
    `INSERT INTO tickets (ticket_no, reporter_name, issue, status, created_at, closed_at) VALUES
     ('MT-OLD-OPEN', 'ผู้ทดสอบ', 'ค้างสามวัน', 'waiting', now() - interval '73 hours', NULL),
     ('MT-NEW-OPEN', 'ผู้ทดสอบ', 'เพิ่งแจ้ง', 'waiting', now() - interval '2 hours', NULL),
     ('MT-SLOW', 'ผู้ทดสอบ', 'ปิดช้า', 'closed', now() - interval '100 hours', now() - interval '70 hours'),
     ('MT-ALMOST-2D', 'ผู้ทดสอบ', 'เกือบสองวัน', 'closed', now() - interval '47 hours 59 minutes', now())`
  );
  tickets = await get('/api/tickets');
});

test('a ticket is timed from when it was reported until it closed, or until now', () => {
  const shown = (id: string) => {
    const { durationHours, durationText, overdue } = tickets.find((t) => t.id === id);
    return { hours: Math.round(durationHours), durationText, overdue };
  };
  expect(shown('MT-OLD-OPEN')).toEqual({ hours: 73, durationText: '3 วัน 1 ชม.', overdue: true });
  expect(shown('MT-NEW-OPEN')).toEqual({ hours: 2, durationText: '2 ชม.', overdue: false });
  expect(shown('MT-SLOW')).toEqual({ hours: 30, durationText: '1 วัน 6 ชม.', overdue: false });
  expect(shown('MT-TODAY')).toEqual({ hours: 0, durationText: '0 ชม.', overdue: false });
  // Rounds up to the next day instead of showing "1 วัน 24.0 ชม.".
  expect(shown('MT-ALMOST-2D').durationText).toBe('2 วัน 0 ชม.');
});

test('the average repair time comes from the real times', async () => {
  const { summary } = await get('/api/intelligence');
  const { hours } = await row(
    `SELECT avg(extract(epoch FROM closed_at - created_at) / 3600)::float AS hours FROM tickets WHERE status = 'closed'`
  );
  expect(summary.avgMttrHours).toBeCloseTo(hours, 1);
});

test('the overview has every ticket and an SLA summary that matches the database', async () => {
  const { tickets: listed, sla } = await get('/api/reports/overview');
  expect(listed.map((t: any) => t.id)).toEqual(tickets.map((t) => t.id));
  expect(sla).toMatchObject({
    closedCount: await count(`status = 'closed'`),
    closedInSlaCount: await count(`status = 'closed' AND closed_at - created_at <= interval '24 hours'`),
    overdueCount: await count(`status NOT IN ('closed', 'cancelled') AND now() - created_at > interval '48 hours'`),
  });
  expect(listed.filter((t: any) => t.overdue)).toHaveLength(sla.overdueCount);
});

test('the TV report covers 7 days ending today, in Thai time', async () => {
  const tv = await get('/api/reports/tv');
  expect(tv.days).toHaveLength(7);
  expect(tv.days.at(-1)).toEqual({ date: bangkokToday(), received: tv.receivedToday, closed: tv.closedToday });
  expect(tv.receivedToday).toBeGreaterThan(0);
  expect(tv.closedToday).toBeGreaterThan(0);
  expect(tv.openCount + tv.cancelledCount + tv.sla.closedCount).toBe(tv.tickets.length);
});

test('the LINE text uses the headcount being tried out, or else the saved one', async () => {
  const live = await get('/api/reports/jobs?period=monthly&month=2026-12&section=all&techCount=7&asrsCount=4');
  expect(live.lineText).toContain('อัตรากำลังพลรวม 11 คน');

  await rows(`INSERT INTO app_settings (key, value) VALUES ('manpower', '{"techCount":5,"asrsCount":1}')
              ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
  expect((await get('/api/reports/jobs')).lineText).toContain('อัตรากำลังพลรวม 6 คน');
});

test('the job report lists and counts the tickets that match', async () => {
  const everything = await get('/api/reports/jobs');
  expect(everything.tickets).toHaveLength(tickets.length);
  const closed = await get('/api/reports/jobs?status=closed');
  expect(closed.tickets).toHaveLength(await count(`status = 'closed'`));
  expect(closed.kpi).toMatchObject({ total: closed.tickets.length, closed: closed.tickets.length, pending: 0 });
  const today = bangkokToday();
  const todays = await get(`/api/reports/jobs?period=range&from=${today}&to=${today}`);
  const ids = (report: any) => report.tickets.map((t: any) => t.id);
  expect(ids(todays)).toContain('MT-TODAY');
  expect(ids(await get(`/api/reports/jobs?period=daily&date=${today}`))).toEqual(ids(todays));
  // A cleared field matches nothing, rather than quietly meaning today.
  for (const cleared of ['daily&date=', 'monthly&month=', 'yearly&year=']) {
    expect((await get(`/api/reports/jobs?period=${cleared}`)).tickets).toEqual([]);
  }
});

test('every number in the job report follows the month and the section', async () => {
  const inNovember = `created_at >= '2026-11-01T00:00:00+07:00' AND created_at < '2026-12-01T00:00:00+07:00'`;
  const november = await get('/api/reports/jobs?period=monthly&month=2026-11');
  expect(november.kpi.total).toBe(await count(inNovember));
  expect(november.kpi.total).toBeGreaterThan(0);
  expect(november.kpi.total).toBeLessThan(tickets.length);
  expect(november.categories.reduce((n: number, c: any) => n + c.count, 0)).toBe(november.kpi.total);

  const asrs = await get('/api/reports/jobs?period=monthly&month=2026-11&section=asrs&status=closed');
  expect(asrs.tickets.every((t: any) => t.section === 'ส่วนงาน Support ASRS')).toBe(true);
  expect(asrs.kpi.total).toBeLessThan(november.kpi.total);
  // The choices, and the text for LINE, do not shrink with the status filter.
  expect(asrs.categoryNames).toEqual(november.categoryNames);
  expect(asrs.lineText).toContain('ประจำเดือน พฤศจิกายน 2569 · ส่วนงาน Support ASRS');
  expect(asrs.lineText).toBe(
    (await get('/api/reports/jobs?period=monthly&month=2026-11&section=asrs')).lineText
  );
});

test('the page, the monthly summary and the dashboard show the same numbers for a month', async () => {
  const query = `month=${bangkokToday().slice(0, 7)}&section=maint`;
  const { kpi } = await get(`/api/reports/jobs?period=monthly&${query}`);
  expect((await get(`/api/reports/monthly-summary?${query}`)).kpi).toEqual(kpi);
  expect((await get(`/api/reports/dashboard?${query}`)).kpi).toEqual(kpi);
});

test('the monthly summary and the dashboard agree on the same month', async () => {
  const month = bangkokToday().slice(0, 7);
  const summary = await get(`/api/reports/monthly-summary?month=${month}&section=all`);
  const dashboard = await get(`/api/reports/dashboard?month=${month}&section=all&techCount=2&asrsCount=2`);
  expect(summary.kpi).toEqual(dashboard.kpi);
  expect(summary.monthLabel).toBe(dashboard.monthLabel);
  expect(dashboard.manpower).toBe(4);
});

test('the history adds up costs and parts, and follows the filters', async () => {
  const all = await get('/api/reports/history');
  expect(all.tickets).toHaveLength(tickets.length);
  expect(all.periodLabel).toBe('ทุกช่วงเวลา');
  const total = await row('SELECT sum(parts_cost + vat_cost + extra_cost)::float AS n FROM tickets');
  expect(all.costs.total).toBeCloseTo(total.n, 2);
  const parts = await row('SELECT COALESCE(sum(qty), 0)::int AS n FROM material_requests');
  expect(all.replacedPartsQty).toBe(parts.n);

  const found = await get(`/api/reports/history?search=${encodeURIComponent(' mt-today ')}`);
  expect(found.tickets.map((t: any) => t.id)).toEqual(['MT-TODAY']);
  expect(found.costs).toEqual({ parts: 100, vat: 7, extra: 50, total: 157 });
  expect(found).toMatchObject({ closedCount: 1, closedPercent: 100, replacedPartsQty: 0 });
  expect(found.monthlyCosts).toEqual([{ month: expect.any(String), jobs: 1, total: 157 }]);
  expect(found.yearlyCosts).toEqual([{ year: expect.stringMatching(/^25\d\d$/), jobs: 1, total: 157 }]);
  expect(all.yearlyCosts.reduce((n: number, y: any) => n + y.total, 0)).toBeCloseTo(all.costs.total, 2);
  // The list of categories to choose from does not shrink with the filters.
  expect(found.categories).toEqual(all.categories);

  // The search box promises these too.
  const technician = tickets.find((t) => t.technicianName && t.technicianName !== '-').technicianName;
  const byTechnician = await get(`/api/reports/history?search=${encodeURIComponent(technician)}`);
  expect(byTechnician.tickets.some((t: any) => t.technicianName === technician)).toBe(true);

  const byStatus = await get(`/api/reports/history?search=${encodeURIComponent('ปิดงาน')}`);
  expect(byStatus.tickets.every((t: any) => t.status === 'closed')).toBe(true);
  const day = await get('/api/reports/history?range=day');
  expect(day.periodLabel).toMatch(/^วันที่ \d{2}\/\d{2}\/\d{4}$/);
  expect(day.tickets.length).toBeLessThan(all.tickets.length);
});

test('the ticket form gets the branches that spare parts can be sent to', async () => {
  expect((await get('/api/tickets/form-options')).branches).toEqual(ALL_BRANCHES);
});

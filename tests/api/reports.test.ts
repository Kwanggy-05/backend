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
    `INSERT INTO tickets (ticket_no, reporter_name, category_short, issue, status, duration_hours, created_at, closed_at, parts_cost, vat_cost, extra_cost)
     VALUES ('MT-TODAY', 'ผู้ทดสอบ', 'ซ่', 'ทดสอบรายงาน', 'closed', 30, now(), now(), 100, 7, 50)`
  );
  tickets = await get('/api/tickets');
});

test('the overview has every ticket and an SLA summary that matches the database', async () => {
  const { tickets: listed, sla } = await get('/api/reports/overview');
  expect(listed.map((t: any) => t.id)).toEqual(tickets.map((t) => t.id));
  expect(sla).toMatchObject({
    closedCount: await count(`status = 'closed'`),
    closedInSlaCount: await count(`status = 'closed' AND duration_hours <= 24`),
    overdueCount: await count(`status NOT IN ('closed', 'cancelled') AND duration_hours > 48`),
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

test('the realtime report uses the headcount being tried out, or else the saved one', async () => {
  const live = await get('/api/reports/realtime?month=2026-12&section=all&techCount=7&asrsCount=4');
  expect(live.total).toBe(tickets.length);
  expect(live.categories.reduce((n: number, c: any) => n + c.count, 0)).toBe(tickets.length);
  expect(live.lineText).toContain('อัตรากำลังพลรวม 11 คน');

  await rows(`INSERT INTO app_settings (key, value) VALUES ('manpower', '{"techCount":5,"asrsCount":1}')
              ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
  expect((await get('/api/reports/realtime')).lineText).toContain('อัตรากำลังพลรวม 6 คน');
});

test('the job report lists and counts the tickets that match', async () => {
  const everything = await get('/api/reports/jobs');
  expect(everything.tickets).toHaveLength(tickets.length);
  const closed = await get('/api/reports/jobs?status=closed');
  expect(closed.tickets).toHaveLength(await count(`status = 'closed'`));
  expect(closed.kpi).toMatchObject({ total: closed.tickets.length, closed: closed.tickets.length, pending: 0 });
  const today = bangkokToday();
  const todays = await get(`/api/reports/jobs?period=range&from=${today}&to=${today}`);
  expect(todays.tickets.map((t: any) => t.id)).toContain('MT-TODAY');
  // A cleared month field matches nothing, rather than quietly meaning this month.
  expect((await get('/api/reports/jobs?period=monthly&month=')).tickets).toEqual([]);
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
  // The list of categories to choose from does not shrink with the filters.
  expect(found.categories).toEqual(all.categories);

  const byStatus = await get(`/api/reports/history?search=${encodeURIComponent('ปิดงาน')}`);
  expect(byStatus.tickets.every((t: any) => t.status === 'closed')).toBe(true);
  const day = await get('/api/reports/history?range=day');
  expect(day.periodLabel).toMatch(/^วันที่ \d{2}\/\d{2}\/\d{4}$/);
  expect(day.tickets.length).toBeLessThan(all.tickets.length);
});

test('the ticket form gets the branches that spare parts can be sent to', async () => {
  expect((await get('/api/tickets/form-options')).branches).toEqual(ALL_BRANCHES);
});

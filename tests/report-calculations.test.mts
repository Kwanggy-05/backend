// The numbers and texts of the reports, checked on a handful of tickets.
import { expect, test } from 'bun:test';

import * as calc from '../src/modules/reports/calculations';
import { isClosedInSla, isOverdue, needsAttention } from '../src/modules/tickets/sla';

const MAINT = calc.SECTION_NAMES.maint;
const ASRS = calc.SECTION_NAMES.asrs;

const ticket = (fields: object): any => ({
  createdAt: '05/12/2569 08:00:00',
  section: MAINT,
  category: 'งานซ่อมบำรุงทั่วไป',
  issue: 'อาการ',
  durationHours: 0,
  status: 'waiting',
  partsCost: 0,
  vatCost: 0,
  extraCost: 0,
  ...fields,
});

const tickets = [
  ticket({ id: 'MT-1', status: 'closed', closedAt: '06/12/2569 09:00:00', durationHours: 24 }),
  ticket({ id: 'MT-2', createdAt: '10/12/2569 08:00:00', category: 'งานไอที', issue: 'คอมไม่ติด', carriedOver: true }),
  ticket({ id: 'MT-3', createdAt: '15/12/2569 08:00:00', category: 'งานซ่อม ASRS', section: ASRS, status: 'cancelled' }),
  ticket({ id: 'MT-4', createdAt: '20/12/2569 08:00:00', category: 'งานซ่อม ASRS', section: ASRS, status: 'waiting_parts', issue: 'รอสายพาน' }),
  ticket({ id: 'MT-5', createdAt: '20/11/2569 08:00:00', category: 'งานไฟฟ้า', issue: 'ไฟดับ' }),
  ticket({ id: 'MT-6', createdAt: '05/01/2570 08:00:00', category: 'งานไฟฟ้า' }),
];
const manpower = { techCount: 2, asrsCount: 1 };
const noDates = { period: 'all', date: '', month: '', year: '', from: '', to: '' };
const december = { ...noDates, period: 'monthly', month: '2026-12' };
const ids = (list: { id: string }[]) => list.map((t) => t.id);

test('a cancelled ticket is not counted as open in its section', () => {
  expect(calc.busiestSections(tickets).find((s) => s.name === ASRS)).toEqual({
    name: ASRS, total: 2, closed: 0, open: 1, closedPercent: 0,
  });
  const closed = ticket({ section: ASRS, status: 'closed' });
  expect(calc.busiestSections([...tickets, closed]).find((s) => s.name === ASRS)?.closedPercent).toBe(50);
});

test('a ticket is overdue after 48 hours, as long as it is open', () => {
  expect(isOverdue({ status: 'repairing', durationHours: 48 })).toBe(false);
  expect(isOverdue({ status: 'repairing', durationHours: 48.01 })).toBe(true);
  expect(isOverdue({ status: 'closed', durationHours: 99 })).toBe(false);
  expect(isOverdue({ status: 'cancelled', durationHours: 99 })).toBe(false);
});

test('closing within 24 hours meets the target', () => {
  expect(isClosedInSla({ status: 'closed', durationHours: 24 })).toBe(true);
  expect(isClosedInSla({ status: 'closed', durationHours: 24.5 })).toBe(false);
  expect(isClosedInSla({ status: 'done', durationHours: 1 })).toBe(false);
});

test('overdue and urgent tickets need attention until they are closed or cancelled', () => {
  const calm = { status: 'waiting', durationHours: 1, urgency: 'ปกติ' } as const;
  expect(needsAttention(calm)).toBe(false);
  expect(needsAttention({ ...calm, durationHours: 49 })).toBe(true);
  expect(needsAttention({ ...calm, critical: true })).toBe(true);
  for (const urgency of ['เร่งด่วน', 'วิกฤต'] as const) {
    expect(needsAttention({ ...calm, urgency })).toBe(true);
    expect(needsAttention({ ...calm, urgency, status: 'closed' })).toBe(false);
    expect(needsAttention({ ...calm, urgency, status: 'cancelled' })).toBe(false);
  }
});

test('the SLA summary counts closed and overdue tickets', () => {
  expect(calc.computeSla([])).toEqual({
    closedCount: 0, averageClosedHours: 0, closedInSlaCount: 0, closedInSlaPercent: 0, overdueCount: 0,
  });
  const list = [tickets[0], ticket({ status: 'closed', durationHours: 30 }), ticket({ durationHours: 60 })];
  expect(calc.computeSla(list)).toEqual({
    closedCount: 2, averageClosedHours: 27, closedInSlaCount: 1, closedInSlaPercent: 50, overdueCount: 1,
  });
});

test('ticket dates are read from the Buddhist era', () => {
  expect(calc.parseTicketDate('05/12/2569 08:15:00')).toEqual({
    day: 5, month: 12, year: 2569, monthKey: '2026-12', isoDate: '2026-12-05',
  });
  for (const bad of [undefined, '', 'bad', '40/12/2569']) expect(calc.parseTicketDate(bad)).toBeNull();
});

test('a monthly report covers only what was reported in that month', () => {
  expect(ids(calc.reportedInMonth(tickets, '2026-12', 'all'))).toEqual(['MT-1', 'MT-2', 'MT-3', 'MT-4']);
  expect(ids(calc.reportedInMonth(tickets, '2026-12', 'asrs'))).toEqual(['MT-3', 'MT-4']);
  for (const bad of ['', 'bad', '2026-13']) expect(calc.reportedInMonth(tickets, bad, 'all')).toEqual([]);
});

test('jobs are filtered by period, section, status and category together', () => {
  const all = { ...december, period: 'all', section: 'all', status: 'all', category: 'all' } as const;
  expect(calc.filterJobs(tickets, all)).toHaveLength(6);
  expect(ids(calc.filterJobs(tickets, { ...all, period: 'daily', date: '2026-12-10' }))).toEqual(['MT-2']);
  expect(ids(calc.filterJobs(tickets, { ...all, period: 'range', from: '2026-12-10', to: '2026-12-15' }))).toEqual(['MT-2', 'MT-3']);
  expect(ids(calc.filterJobs(tickets, { ...all, section: 'maint', status: 'closed' }))).toEqual(['MT-1']);
  expect(ids(calc.filterJobs(tickets, { ...all, category: 'งานไฟฟ้า' }))).toEqual(['MT-5', 'MT-6']);
});

test('a month or a year leaves out what was reported before it', () => {
  const chosen = (period: object) => ids(calc.reportedIn(tickets, { ...noDates, ...period }, 'all'));
  expect(chosen({ period: 'monthly', month: '2026-12' })).toEqual(['MT-1', 'MT-2', 'MT-3', 'MT-4']);
  expect(chosen({ period: 'monthly', month: '2026-11' })).toEqual(['MT-5']);
  expect(chosen({ period: 'yearly', year: '2026' })).toEqual(['MT-1', 'MT-2', 'MT-3', 'MT-4', 'MT-5']);
  expect(chosen({ period: 'yearly', year: '2027' })).toEqual(['MT-6']);
  for (const cleared of ['daily', 'monthly', 'yearly']) expect(chosen({ period: cleared })).toEqual([]);
  expect(chosen({ period: 'range' })).toHaveLength(6);
});

test('the period in words', () => {
  const words = (period: object) => calc.periodText({ ...noDates, ...period });
  expect(words({})).toBe('ทุกช่วงเวลา');
  expect(words({ period: 'daily', date: '2026-12-05' })).toBe('ประจำวันที่ 05/12/2569');
  expect(words({ period: 'monthly', month: '2026-12' })).toBe('ประจำเดือน ธันวาคม 2569');
  expect(words({ period: 'yearly', year: '2026' })).toBe('ประจำปี 2569');
  expect(words({ period: 'range', from: '2026-12-01' })).toBe('วันที่ 01/12/2569 – ...');
  expect(words({ period: 'monthly' })).toBe('-');
});

test('cancelled tickets count in the total but not against the close rate', () => {
  expect(calc.computeKpi(tickets.slice(0, 5))).toEqual({
    total: 5, assigned: 4, closed: 1, pending: 3, cancelled: 1, closeRate: 25,
  });
  expect(calc.computeKpi([])).toMatchObject({ total: 0, closeRate: 0 });
});

test('work per person is zero when nobody is in the team', () => {
  const [maint, asrs] = calc.computeSectionStats(tickets.slice(0, 5), { techCount: 2, asrsCount: 0 });
  expect(maint).toMatchObject({ total: 3, closed: 1, pending: 2, closedPercent: 33.3, receivedPerManpower: 1.5, closedPerManpower: 0.5 });
  expect(asrs).toMatchObject({ total: 2, cancelled: 1, manpower: 0, receivedPerManpower: 0, closedPerManpower: 0 });
});

test('weeks count what was received and closed within that month only', () => {
  const weekly = calc.computeWeeklyStats(tickets, '2026-12');
  expect(weekly.map((w) => w.received)).toEqual([1, 1, 2, 0, 0]);
  expect(weekly.map((w) => w.closed)).toEqual([1, 0, 0, 0, 0]);
});

test('pending work lists carried-over tickets first, then the oldest', () => {
  expect(ids(calc.pendingOldestFirst(tickets.slice(0, 5)))).toEqual(['MT-2', 'MT-5', 'MT-4']);
});

test('the LINE text', () => {
  const text = calc.buildLineSummary(tickets, december, 'all', manpower);
  expect(text).toMatch(/^📋 สรุปผลการปฏิบัติงาน แผนกเทคนิค\n/);
  for (const line of [
    'ศูนย์กระจายสินค้า | ประจำเดือน ธันวาคม 2569 · รวมทั้งแผนกเทคนิค',
    '• อัตราปิดงาน 33.3%',
    '• อัตรากำลังพลรวม 3 คน — เทคนิคซ่อมบำรุง 2 คน | Support ASRS 1 คน',
    '• ส่วนงานซ่อมบำรุงเทคนิค: 2 งาน | ปิด 1 | คงค้าง 1 | 1.0 งาน/คน',
    '• ยกเลิกงาน 1 งาน (ไม่นำมาคำนวณอัตราปิดงาน)',
    '2. MT-4 · รอสายพาน | รออะไหล่',
  ]) expect(text.split('\n')).toContain(line);
  // The cancelled ASRS ticket is left out, so the groups add up to the 3 assigned tickets.
  expect(text).toMatch(/\d\. งานซ่อม ASRS — 1 งาน \(33\.3%\) \| ปิด 0 \| คงค้าง 1/);
  expect(calc.buildLineSummary(tickets, december, 'maint', manpower)).not.toContain(ASRS);
  expect(calc.buildLineSummary([], december, 'all', manpower)).toContain('ยังไม่มีงานในช่วงนี้');
});

test('the monthly summary', () => {
  const data = calc.buildMonthlySummary(tickets, '2026-12', 'all');
  expect(data).toMatchObject({ monthLabel: 'ธันวาคม 2569', sectionLabel: 'แผนกเทคนิค', pendingTotal: 2 });
  expect(data.insights[0]).toBe('งานซ่อมบำรุงทั่วไป มีจำนวนสูงสุด 1 งาน คิดเป็น 100% ของงานที่ปิดแล้ว');
  expect(data.insights[1]).toBe('มีกลุ่มงานเดียวที่ปิดงานได้ในเดือนนี้');
  expect(data.insights[2]).toBe('ภาพรวมมีอัตราปิดงาน 33.3% และมีงานคงค้าง 2 งาน');
  expect(data.summary).toContain('งานแจ้งซ่อม 3 งาน (ไม่รวมที่ยกเลิก 1 งาน) ดำเนินการแล้วเสร็จ 1 งาน คิดเป็น 33.3%');
  const empty = calc.buildMonthlySummary([], '2026-12', 'all');
  expect(empty.summary).toBe('ยังไม่มีข้อมูลงานในเดือนนี้ (ธันวาคม 2569)');
  expect(JSON.stringify(empty)).not.toContain('NaN');
});

test('the executive dashboard', () => {
  const data = calc.buildExecutiveDashboard(tickets, '2026-12', 'all', manpower);
  expect(data).toMatchObject({ manpower: 3, receivedPerPerson: 1, closedPerPerson: 0.3 });
  expect(data.summary).toContain('ทีมช่าง 3 คน รับงาน 3 งาน หรือ 1.0 งานต่อคน');
  const maint = calc.buildExecutiveDashboard(tickets, '2026-12', 'maint', manpower);
  expect(maint.sections.map((s) => s.key)).toEqual(['maint']);
  expect(maint.manpower).toBe(2);
  const empty = calc.buildExecutiveDashboard([], '2026-12', 'all', { techCount: 0, asrsCount: 0 });
  expect(JSON.stringify(empty)).not.toContain('NaN');
});

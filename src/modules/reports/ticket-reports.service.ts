// The reports about repair tickets: reads the tickets and hands them to calculations.ts.
import type { RepairTicket } from '../tickets/types';
import type {
  ExecutiveDashboard,
  HistoryReport,
  JobReport,
  Manpower,
  MonthlySummary,
  OverviewReport,
  SectionKey,
  TvReport,
} from './types';

import { bangkokToday } from '../../shared/format';
import { text } from '../../shared/input';
import { getMaterialRequests } from '../materials/service';
import { getTickets } from '../tickets/service';
import { isOpen } from '../tickets/sla';
import * as calc from './calculations';
import { getAppSetting } from './service';

/** The query string as it arrives: any part may be missing. */
export type ReportQuery = Record<string, string | undefined>;

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];

// ---------------------------------------------------------------- reading the filters

/** Left out means this month. An empty or odd value is kept, and matches no tickets. */
const monthOf = (query: ReportQuery) => query.month ?? bangkokToday().slice(0, 7);

const periodOf = (query: ReportQuery): calc.Period => ({
  period: query.period ?? 'all',
  date: query.date ?? bangkokToday(),
  month: monthOf(query),
  year: query.year ?? bangkokToday().slice(0, 4),
  from: query.from ?? '',
  to: query.to ?? '',
});

const sectionOf = (query: ReportQuery): SectionKey =>
  query.section === 'maint' || query.section === 'asrs' ? query.section : 'all';

/** The headcount being tried out on the page, or else the saved one. */
async function manpowerOf(query: ReportQuery): Promise<Manpower> {
  const saved = (await getAppSetting('manpower', {})) as Partial<Manpower>;
  return {
    techCount: Number(query.techCount ?? saved.techCount ?? 2),
    asrsCount: Number(query.asrsCount ?? saved.asrsCount ?? 2),
  };
}

// ---------------------------------------------------------------- live screens

export async function getOverviewReport(): Promise<OverviewReport> {
  const tickets = await getTickets();
  return { tickets, sla: calc.computeSla(tickets) };
}

/** Today and the 6 days before it, oldest first. */
function lastSevenDays() {
  const today = Date.parse(`${bangkokToday()}T00:00:00Z`);
  return Array.from({ length: 7 }, (_, index) =>
    new Date(today - (6 - index) * 86_400_000).toISOString().slice(0, 10)
  );
}

export async function getTvReport(): Promise<TvReport> {
  const tickets = await getTickets();
  const sla = calc.computeSla(tickets);
  const openCount = tickets.filter(isOpen).length;
  const received = tickets.map((t) => calc.parseTicketDate(t.createdAt)?.isoDate);
  const closed = tickets.map((t) => calc.parseTicketDate(t.closedAt)?.isoDate);
  const days = lastSevenDays().map((date) => ({
    date,
    received: received.filter((day) => day === date).length,
    closed: closed.filter((day) => day === date).length,
  }));
  const today = days.at(-1)!;
  return {
    tickets,
    sla,
    openCount,
    cancelledCount: tickets.filter((t) => t.status === 'cancelled').length,
    closedPercent: calc.wholePercent(sla.closedCount, tickets.length),
    overduePercent: calc.wholePercent(sla.overdueCount, openCount),
    receivedToday: today.received,
    closedToday: today.closed,
    sections: calc.busiestSections(tickets),
    days,
  };
}

// ---------------------------------------------------------------- documents

/** Every category that has tickets, for a filter that must not shrink as it is used. */
const categoryNamesOf = (tickets: RepairTicket[]) =>
  [...new Set(tickets.map((t) => t.category as string))].filter((c) => c && c !== '-');

/** The Real-time report page and the files made from it, so the two always agree. */
export async function getJobReport(query: ReportQuery): Promise<JobReport> {
  const [all, manpower] = await Promise.all([getTickets(), manpowerOf(query)]);
  const tickets = calc.filterJobs(all, {
    ...periodOf(query),
    section: sectionOf(query),
    status: query.status ?? 'all',
    category: query.category ?? 'all',
  });
  return {
    tickets,
    kpi: calc.computeKpi(tickets),
    categories: calc.computeCategoryStats(tickets),
    sections: calc.computeSectionStats(tickets, manpower),
    categoryNames: categoryNamesOf(all),
    lineText: calc.buildLineSummary(all, periodOf(query), sectionOf(query), manpower),
  };
}

export async function getMonthlySummary(query: ReportQuery): Promise<MonthlySummary> {
  return calc.buildMonthlySummary(await getTickets(), monthOf(query), sectionOf(query));
}

export async function getExecutiveDashboard(query: ReportQuery): Promise<ExecutiveDashboard> {
  const [tickets, manpower] = await Promise.all([getTickets(), manpowerOf(query)]);
  return calc.buildExecutiveDashboard(tickets, monthOf(query), sectionOf(query), manpower);
}

// ---------------------------------------------------------------- history

type TicketDate = NonNullable<ReturnType<typeof calc.parseTicketDate>>;

/** "Day", "month" and "year" mean those of the newest ticket, not of today. */
function historyPeriod(range: string, newest: TicketDate | null) {
  if (range !== 'day' && range !== 'month' && range !== 'year') {
    return { label: 'ทุกช่วงเวลา', includes: () => true };
  }
  if (!newest) return { label: 'ไม่มีข้อมูลวันที่', includes: () => false };
  const [day, month] = [newest.day, newest.month].map((n) => String(n).padStart(2, '0'));
  const label = {
    day: `วันที่ ${day}/${month}/${newest.year}`,
    month: `เดือน ${THAI_MONTHS_SHORT[newest.month - 1]} ${newest.year}`,
    year: `ปี ${newest.year}`,
  }[range];
  const length = { day: 10, month: 7, year: 4 }[range];
  const wanted = newest.isoDate.slice(0, length);
  return {
    label,
    includes: (ticket: RepairTicket) =>
      calc.parseTicketDate(ticket.createdAt)?.isoDate.slice(0, length) === wanted,
  };
}

export async function getHistoryReport(query: ReportQuery): Promise<HistoryReport> {
  const [all, requests] = await Promise.all([getTickets(), getMaterialRequests()]);
  const search = text(query.search).toLowerCase();
  const category = query.category ?? 'all';
  const newest = all
    .map((t) => calc.parseTicketDate(t.createdAt))
    .reduce((a, b) => (b && (!a || b.isoDate > a.isoDate) ? b : a), null);
  const period = historyPeriod(query.range ?? 'all', newest);

  const tickets = all.filter(
    (t) =>
      (category === 'all' || t.category === category) &&
      (!search ||
        [
          t.id,
          t.issue,
          t.reporterName,
          t.technicianName,
          t.workingWith,
          t.deviceName,
          t.assetCode,
          t.location,
          t.category,
          calc.REPORT_STATUS_LABELS[t.status],
        ].some((value) => value?.toLowerCase().includes(search))) &&
      period.includes(t)
  );
  const ticketNos = new Set(tickets.map((t) => t.id));
  const closedCount = tickets.filter((t) => t.status === 'closed').length;
  const byMonth = Map.groupBy(tickets, (t) => calc.parseTicketDate(t.createdAt)?.monthKey ?? '');
  const byYear = Map.groupBy(tickets, (t) => String(calc.parseTicketDate(t.createdAt)?.year ?? '-'));

  return {
    tickets,
    categories: categoryNamesOf(all),
    periodLabel: period.label,
    closedCount,
    closedPercent: calc.wholePercent(closedCount, tickets.length),
    replacedPartsQty: requests
      .filter((r) => ticketNos.has(r.jobId))
      .reduce((total, r) => total + r.qty, 0),
    costs: calc.computeCosts(tickets),
    frequentCategories: calc
      .categoryShares(tickets)
      .slice(0, 6)
      .map(({ name, count }) => ({ name, count })),
    monthlyCosts: [...byMonth]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 12)
      .map(([key, rows]) => {
        const [year, month] = key.split('-').map(Number);
        return {
          month: key ? `${THAI_MONTHS_SHORT[month! - 1]} ${year! + 543}` : '-',
          jobs: rows.length,
          total: calc.computeCosts(rows).total,
        };
      }),
    yearlyCosts: [...byYear]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([year, rows]) => ({ year, jobs: rows.length, total: calc.computeCosts(rows).total })),
  };
}

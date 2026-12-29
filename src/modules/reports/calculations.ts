// The arithmetic behind the reports. Nothing here reads the database or knows the time;
// it only turns a list of tickets into numbers.
import type { RepairTicket } from '../tickets/types';
import type {
  CategoryStat,
  ExecutiveDashboard,
  KpiStats,
  Manpower,
  MonthlySummary,
  SectionKey,
  SectionProgress,
  SectionStat,
  SlaSummary,
  WeeklyStat,
} from './types';

import { isClosedInSla, isOpen, isOverdue } from '../tickets/sla';

export const SECTION_NAMES: Record<'maint' | 'asrs', string> = {
  maint: 'ส่วนงานซ่อมบำรุงเทคนิค',
  asrs: 'ส่วนงาน Support ASRS',
};

/** The wording used in reports, which is longer than the one in error messages. */
export const REPORT_STATUS_LABELS: Record<RepairTicket['status'], string> = {
  waiting: 'รอช่างรับ',
  accepted: 'รับงาน',
  repairing: 'อยู่ระหว่างการดำเนินการซ่อม',
  waiting_parts: 'รออะไหล่',
  waiting_vendor: 'ประสานงานผู้รับเหมาภายนอก',
  done: 'ดำเนินการซ่อมเรียบร้อย',
  need_replace: 'ต้องเปลี่ยนใหม่',
  waiting_inspect: 'รอตรวจรับ',
  pending_cancel: 'รออนุมัติยกเลิก',
  closed: 'ปิดงาน',
  cancelled: 'ยกเลิกงาน',
};

const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

const WEEKS = [
  { label: 'สัปดาห์ 1', from: 1, to: 7 },
  { label: 'สัปดาห์ 2', from: 8, to: 14 },
  { label: 'สัปดาห์ 3', from: 15, to: 21 },
  { label: 'สัปดาห์ 4', from: 22, to: 28 },
  { label: 'สัปดาห์ 5', from: 29, to: 31 },
];

// ---------------------------------------------------------------- numbers and dates

const round1 = (value: number) => Math.round(value * 10) / 10;
const pad2 = (value: number) => String(value).padStart(2, '0');
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** A share in whole percent; 0 when there is nothing to divide by. */
export const wholePercent = (part: number, all: number) => (all ? Math.round((part / all) * 100) : 0);

const percentText = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1);

const headcount = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** Reads YYYY-MM, or gives null when it is not a month. */
function parseMonth(value: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month, lastDay: new Date(Date.UTC(year, month, 0)).getUTCDate() };
}

/** Reads the Buddhist-era date that tickets carry, such as "05/12/2569 08:00:00". */
export function parseTicketDate(value: string | undefined) {
  const [day, month, year] = (value ?? '').split(' ')[0]!.split('/').map(Number);
  if (!day || !month || !year || month > 12 || day > 31) return null;
  const monthKey = `${year - 543}-${pad2(month)}`;
  return { day, month, year, monthKey, isoDate: `${monthKey}-${pad2(day)}` };
}

export function thaiMonth(value: string) {
  const parsed = parseMonth(value);
  return parsed ? `${THAI_MONTHS[parsed.month - 1]} ${parsed.year + 543}` : '-';
}

// ---------------------------------------------------------------- choosing tickets

/** Which part of time a report is about. Only the field that belongs to `period` is read. */
export type Period = {
  /** 'daily', 'monthly', 'yearly' or 'range'; anything else means all time. */
  period: string;
  /** YYYY-MM-DD */
  date: string;
  /** YYYY-MM */
  month: string;
  /** YYYY, not in the Buddhist era. */
  year: string;
  from: string;
  to: string;
};

/**
 * The first and last date a period covers, or null when it is not filled in properly.
 * Only work reported on those dates counts: what is still open from before is not in it.
 */
export function datesOf(period: Period): { from: string; to: string } | null {
  switch (period.period) {
    case 'daily':
      return period.date ? { from: period.date, to: period.date } : null;
    case 'monthly': {
      const month = parseMonth(period.month);
      return month && { from: `${period.month}-01`, to: `${period.month}-${pad2(month.lastDay)}` };
    }
    case 'yearly':
      return /^\d{4}$/.test(period.year)
        ? { from: `${period.year}-01-01`, to: `${period.year}-12-31` }
        : null;
    case 'range':
      return { from: period.from, to: period.to };
    default:
      return { from: '', to: '' };
  }
}

const thaiDate = (isoDate: string) => {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${Number(year) + 543}`;
};

/** The period in words, for the heading of a written report. */
export function periodText(period: Period) {
  if (!datesOf(period)) return '-';
  switch (period.period) {
    case 'daily':
      return `ประจำวันที่ ${thaiDate(period.date)}`;
    case 'monthly':
      return `ประจำเดือน ${thaiMonth(period.month)}`;
    case 'yearly':
      return `ประจำปี ${Number(period.year) + 543}`;
    case 'range':
      if (!period.from && !period.to) return 'ทุกช่วงเวลา';
      return `วันที่ ${period.from ? thaiDate(period.from) : '...'} – ${period.to ? thaiDate(period.to) : '...'}`;
    default:
      return 'ทุกช่วงเวลา';
  }
}

export function reportedIn(tickets: RepairTicket[], period: Period, section: SectionKey) {
  const dates = datesOf(period);
  if (!dates) return [];
  return tickets.filter((ticket) => {
    if (dates.from || dates.to) {
      const date = parseTicketDate(ticket.createdAt);
      if (!date) return false;
      if (dates.from && date.isoDate < dates.from) return false;
      if (dates.to && date.isoDate > dates.to) return false;
    }
    return section === 'all' || ticket.section === SECTION_NAMES[section];
  });
}

/** What a monthly report covers: the tickets reported in that month. */
export const reportedInMonth = (tickets: RepairTicket[], month: string, section: SectionKey) =>
  reportedIn(tickets, { period: 'monthly', month, date: '', year: '', from: '', to: '' }, section);

export type JobFilters = Period & {
  section: SectionKey;
  status: string;
  category: string;
};

export function filterJobs(tickets: RepairTicket[], filters: JobFilters) {
  return reportedIn(tickets, filters, filters.section).filter((ticket) => {
    if (filters.status !== 'all' && ticket.status !== filters.status) return false;
    return filters.category === 'all' || ticket.category === filters.category;
  });
}

const unrepairable = (tickets: RepairTicket[]) =>
  tickets.filter((t) => t.status === 'need_replace' || t.repairResult === 'ต้องเปลี่ยนใหม่');

/** Open tickets: those carried over from earlier first, then the oldest. */
export function pendingOldestFirst(tickets: RepairTicket[]) {
  const dateOf = (ticket: RepairTicket) => parseTicketDate(ticket.createdAt)?.isoDate ?? '9999-12-31';
  return tickets
    .filter(isOpen)
    .sort(
      (a, b) =>
        Number(b.carriedOver ?? false) - Number(a.carriedOver ?? false) ||
        dateOf(a).localeCompare(dateOf(b)) ||
        a.id.localeCompare(b.id)
    );
}

// ---------------------------------------------------------------- counting

export function computeKpi(tickets: RepairTicket[]): KpiStats {
  const total = tickets.length;
  const cancelled = tickets.filter((t) => t.status === 'cancelled').length;
  const closed = tickets.filter((t) => t.status === 'closed').length;
  const assigned = total - cancelled;
  return {
    total,
    assigned,
    closed,
    pending: assigned - closed,
    cancelled,
    closeRate: assigned ? round1((closed / assigned) * 100) : 0,
  };
}

/** Tickets per category, the largest first. */
export function computeCategoryStats(tickets: RepairTicket[]): CategoryStat[] {
  return [...Map.groupBy(tickets, (ticket) => ticket.category as string)]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'th'))
    .map(([name, rows]) => ({
      name,
      count: rows.length,
      closed: rows.filter((t) => t.status === 'closed').length,
      pending: rows.filter(isOpen).length,
      percent: round1((rows.length / tickets.length) * 100),
    }));
}

/** Both sections, including one without any tickets. */
export function computeSectionStats(tickets: RepairTicket[], manpower: Manpower): SectionStat[] {
  return (['maint', 'asrs'] as const).map((key) => {
    const kpi = computeKpi(tickets.filter((t) => t.section === SECTION_NAMES[key]));
    const people = headcount(key === 'maint' ? manpower.techCount : manpower.asrsCount);
    return {
      key,
      name: SECTION_NAMES[key],
      shortName: key === 'maint' ? 'ซ่อมบำรุง' : 'Support ASRS',
      total: kpi.total,
      closed: kpi.closed,
      pending: kpi.pending,
      cancelled: kpi.cancelled,
      closedPercent: kpi.closeRate,
      manpower: people,
      receivedPerManpower: people ? round1(kpi.assigned / people) : 0,
      closedPerManpower: people ? round1(kpi.closed / people) : 0,
    };
  });
}

export function computeWeeklyStats(tickets: RepairTicket[], month: string): WeeklyStat[] {
  const countIn = (dates: (string | undefined)[], week: (typeof WEEKS)[number]) =>
    dates.filter((value) => {
      const date = parseTicketDate(value);
      return date?.monthKey === month && date.day >= week.from && date.day <= week.to;
    }).length;
  return WEEKS.map((week) => ({
    label: week.label,
    received: countIn(tickets.map((t) => t.createdAt), week),
    closed: countIn(tickets.map((t) => t.closedAt), week),
  }));
}

/** The two busiest sections, for the live screens. */
export function busiestSections(tickets: RepairTicket[]): SectionProgress[] {
  return [...Map.groupBy(tickets, (ticket) => ticket.section as string)]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 2)
    .map(([name, rows]) => {
      const closed = rows.filter((t) => t.status === 'closed').length;
      const open = rows.filter(isOpen).length;
      return {
        name: name === '-' ? 'ไม่ระบุส่วนงาน' : name,
        total: rows.length,
        closed,
        open,
        closedPercent: wholePercent(closed, closed + open),
      };
    });
}

/** How many tickets each category has, in whole percent. */
export function categoryShares(tickets: RepairTicket[]) {
  return [...Map.groupBy(tickets, (ticket) => ticket.category as string)]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([name, rows]) => ({
      name,
      count: rows.length,
      percent: wholePercent(rows.length, tickets.length),
    }));
}

export function computeSla(tickets: RepairTicket[]): SlaSummary {
  const closed = tickets.filter((t) => t.status === 'closed');
  const inSla = closed.filter(isClosedInSla).length;
  return {
    closedCount: closed.length,
    averageClosedHours: closed.length ? sum(closed.map((t) => t.durationHours)) / closed.length : 0,
    closedInSlaCount: inSla,
    closedInSlaPercent: wholePercent(inSla, closed.length),
    overdueCount: tickets.filter(isOverdue).length,
  };
}

export function computeCosts(tickets: RepairTicket[]) {
  const parts = sum(tickets.map((t) => t.partsCost));
  const vat = sum(tickets.map((t) => t.vatCost));
  const extra = sum(tickets.map((t) => t.extraCost));
  return { parts, vat, extra, total: parts + vat + extra };
}

// ---------------------------------------------------------------- written reports

const sectionLabel = (section: SectionKey) =>
  section === 'all' ? 'แผนกเทคนิค' : SECTION_NAMES[section];

/** How many people the chosen section has. */
function peopleIn(section: SectionKey, manpower: Manpower) {
  const tech = headcount(manpower.techCount);
  const asrs = headcount(manpower.asrsCount);
  return section === 'all' ? tech + asrs : section === 'maint' ? tech : asrs;
}

/** The text that is sent to the LINE group. */
export function buildLineSummary(
  tickets: RepairTicket[],
  period: Period,
  section: SectionKey,
  manpower: Manpower
) {
  const covered = reportedIn(tickets, period, section);
  const kpi = computeKpi(covered);
  // Without cancelled work, so that the groups add up to the assigned total above them.
  const categories = computeCategoryStats(covered.filter((t) => t.status !== 'cancelled'));
  const sections = computeSectionStats(covered, manpower).filter(
    (s) => section === 'all' || s.key === section
  );
  const pending = pendingOldestFirst(covered).slice(0, 5);
  const people = peopleIn(section, manpower);
  const peopleDetail =
    section === 'all'
      ? ` — เทคนิคซ่อมบำรุง ${headcount(manpower.techCount)} คน | Support ASRS ${headcount(manpower.asrsCount)} คน`
      : '';

  return [
    `📋 สรุปผลการปฏิบัติงาน ${sectionLabel(section)}`,
    `ศูนย์กระจายสินค้า | ${periodText(period)} · ${
      section === 'all' ? 'รวมทั้งแผนกเทคนิค' : SECTION_NAMES[section]
    }`,
    '',
    '📊 ภาพรวมผลการดำเนินงาน',
    `• งานที่ได้รับมอบหมาย ${kpi.assigned} งาน`,
    `• ดำเนินการแล้วเสร็จ ${kpi.closed} งาน`,
    `• งานคงค้าง ${kpi.pending} งาน`,
    `• อัตราปิดงาน ${kpi.closeRate.toFixed(1)}%`,
    `• อัตรากำลังพลรวม ${people} คน${peopleDetail}`,
    ...sections.map(
      (s) =>
        `• ${s.name}: ${s.total - s.cancelled} งาน | ปิด ${s.closed} | คงค้าง ${s.pending} | ${s.receivedPerManpower.toFixed(1)} งาน/คน`
    ),
    `• ยกเลิกงาน ${kpi.cancelled} งาน (ไม่นำมาคำนวณอัตราปิดงาน)`,
    '',
    '🔧 สรุปตามกลุ่มงาน',
    ...(categories.length
      ? categories.map(
          (c, index) =>
            `${index + 1}. ${c.name} — ${c.count} งาน (${c.percent.toFixed(1)}%) | ปิด ${c.closed} | คงค้าง ${c.pending}`
        )
      : ['ยังไม่มีงานในช่วงนี้']),
    '',
    '⏱ งานคงค้างที่ต้องติดตาม',
    ...(pending.length
      ? pending.map(
          (t, index) => `${index + 1}. ${t.id} · ${t.issue} | ${REPORT_STATUS_LABELS[t.status]}`
        )
      : ['ไม่มีงานคงค้าง']),
  ].join('\n');
}

function monthlyInsights(kpi: KpiStats, closedCategories: CategoryStat[]) {
  const [top, second] = closedCategories;
  return [
    top
      ? `${top.name} มีจำนวนสูงสุด ${top.count} งาน คิดเป็น ${percentText(top.percent)}% ของงานที่ปิดแล้ว`
      : 'ยังไม่มีงานที่ปิดในเดือนนี้',
    second
      ? `${second.name} จำนวน ${second.count} งาน เป็นกลุ่มงานลำดับรองที่ควรติดตามแนวโน้มซ้ำ`
      : top
        ? 'มีกลุ่มงานเดียวที่ปิดงานได้ในเดือนนี้'
        : 'ยังไม่มีกลุ่มงานที่ปิดงานได้ในเดือนนี้',
    `ภาพรวมมีอัตราปิดงาน ${percentText(kpi.closeRate)}% และมีงานคงค้าง ${kpi.pending} งาน`,
    kpi.pending
      ? `ควรเร่งติดตามงานคงค้าง ${kpi.pending} งาน โดยให้ความสำคัญกับงานเกิน SLA และงานรออะไหล่ก่อน`
      : 'ไม่มีงานคงค้างที่ต้องติดตามในเดือนนี้',
  ];
}

export function buildMonthlySummary(
  tickets: RepairTicket[],
  month: string,
  section: SectionKey
): MonthlySummary {
  const covered = reportedInMonth(tickets, month, section);
  const kpi = computeKpi(covered);
  const closedCategories = computeCategoryStats(covered.filter((t) => t.status === 'closed'));
  const pending = pendingOldestFirst(covered);
  const monthLabel = thaiMonth(month);
  const label = sectionLabel(section);
  const top = closedCategories[0];
  return {
    monthLabel,
    sectionLabel: label,
    kpi,
    closedCategories,
    insights: monthlyInsights(kpi, closedCategories),
    unrepairable: unrepairable(covered),
    pending: pending.slice(0, 6),
    pendingTotal: pending.length,
    summary: kpi.total
      ? `${monthLabel} ${label} ศูนย์กระจายสินค้าวังน้อย รับผิดชอบงานแจ้งซ่อม ${kpi.assigned} งาน${kpi.cancelled ? ` (ไม่รวมที่ยกเลิก ${kpi.cancelled} งาน)` : ''} ดำเนินการแล้วเสร็จ ${kpi.closed} งาน คิดเป็น ${percentText(kpi.closeRate)}% และคงค้าง ${kpi.pending} งาน โดยกลุ่มงานหลักคือ ${top ? `${top.name} ${top.count} งาน` : 'ยังไม่มีงานที่ปิด'}`
      : `ยังไม่มีข้อมูลงานในเดือนนี้ (${monthLabel})`,
  };
}

export function buildExecutiveDashboard(
  tickets: RepairTicket[],
  month: string,
  section: SectionKey,
  manpower: Manpower
): ExecutiveDashboard {
  const covered = reportedInMonth(tickets, month, section);
  const kpi = computeKpi(covered);
  const closedCategories = computeCategoryStats(covered.filter((t) => t.status === 'closed'));
  const people = peopleIn(section, manpower);
  const receivedPerPerson = people ? round1(kpi.assigned / people) : 0;
  const closedPerPerson = people ? round1(kpi.closed / people) : 0;
  const monthLabel = thaiMonth(month);
  const top = closedCategories[0];
  return {
    monthLabel,
    sectionLabel: sectionLabel(section),
    kpi,
    manpower: people,
    receivedPerPerson,
    closedPerPerson,
    weekly: computeWeeklyStats(covered, month),
    closedCategories,
    sections: computeSectionStats(covered, manpower).filter(
      (s) => section === 'all' || s.key === section
    ),
    summary: `${monthLabel} ทีมช่าง ${people} คน รับงาน ${kpi.assigned} งาน หรือ ${receivedPerPerson.toFixed(1)} งานต่อคน ปิดงาน ${kpi.closed} งาน หรือ ${closedPerPerson.toFixed(1)} งานต่อคน อัตราปิดงาน ${percentText(kpi.closeRate)}% คงค้าง ${kpi.pending} งาน โดยกลุ่มงานหลักคือ ${top ? `${top.name} ${top.count} งาน` : '-'} — ควรเร่งลดงานคงค้าง และกระจายงานให้ทั่วถึง`,
  };
}

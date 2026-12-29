// What the frontend sends and receives. Changing these changes the API.
import type { RepairTicket } from '../tickets/types';

export type SectionKey = 'all' | 'maint' | 'asrs';

export type Manpower = { techCount: number; asrsCount: number };

export type KpiStats = {
  total: number;
  /** Everything except cancelled tickets. */
  assigned: number;
  closed: number;
  pending: number;
  cancelled: number;
  /** Closed out of assigned, in percent. Every "อัตราปิดงาน" is this number. */
  closeRate: number;
};

export type CategoryStat = {
  name: string;
  count: number;
  closed: number;
  pending: number;
  percent: number;
};

export type SectionStat = {
  key: 'maint' | 'asrs';
  name: string;
  shortName: string;
  total: number;
  closed: number;
  pending: number;
  cancelled: number;
  /** The close rate of this section: cancelled tickets do not count against it. */
  closedPercent: number;
  manpower: number;
  receivedPerManpower: number;
  closedPerManpower: number;
};

export type WeeklyStat = { label: string; received: number; closed: number };

/** A section as shown on the live screens. */
export type SectionProgress = {
  name: string;
  total: number;
  closed: number;
  open: number;
  /** Closed out of closed and open; cancelled tickets do not count. */
  closedPercent: number;
};

export type SlaSummary = {
  closedCount: number;
  averageClosedHours: number;
  closedInSlaCount: number;
  closedInSlaPercent: number;
  overdueCount: number;
};

export type OverviewReport = { tickets: RepairTicket[]; sla: SlaSummary };

export type TvReport = {
  tickets: RepairTicket[];
  sla: SlaSummary;
  openCount: number;
  cancelledCount: number;
  closedPercent: number;
  /** Overdue out of open tickets, in percent. */
  overduePercent: number;
  receivedToday: number;
  closedToday: number;
  sections: SectionProgress[];
  /** The last 7 days, oldest first. Dates are YYYY-MM-DD in Thai time. */
  days: { date: string; received: number; closed: number }[];
};

export type JobReport = {
  tickets: RepairTicket[];
  kpi: KpiStats;
  categories: CategoryStat[];
  sections: SectionStat[];
  /** Every category in use, whatever the filters. */
  categoryNames: string[];
  /** The text for LINE. It follows the period and the section, not the status or category. */
  lineText: string;
};

export type MonthlySummary = {
  monthLabel: string;
  sectionLabel: string;
  kpi: KpiStats;
  closedCategories: CategoryStat[];
  insights: string[];
  unrepairable: RepairTicket[];
  pending: RepairTicket[];
  pendingTotal: number;
  summary: string;
};

export type ExecutiveDashboard = {
  monthLabel: string;
  sectionLabel: string;
  kpi: KpiStats;
  manpower: number;
  receivedPerPerson: number;
  closedPerPerson: number;
  weekly: WeeklyStat[];
  closedCategories: CategoryStat[];
  sections: SectionStat[];
  summary: string;
};

export type HistoryReport = {
  tickets: RepairTicket[];
  /** Every category in use, whatever the filters. */
  categories: string[];
  periodLabel: string;
  closedCount: number;
  closedPercent: number;
  replacedPartsQty: number;
  costs: { parts: number; vat: number; extra: number; total: number };
  frequentCategories: { name: string; count: number }[];
  /** Newest month first, at most 12. */
  monthlyCosts: { month: string; jobs: number; total: number }[];
  /** Newest year first. */
  yearlyCosts: { year: string; jobs: number; total: number }[];
};

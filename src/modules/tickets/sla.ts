// How fast a repair should go, and which tickets need someone's attention.
// The limits live here only; the frontend shows the answers and never works them out itself.
import type { RepairTicket } from './types';

/** A ticket closed within this many hours met the target. */
export const SLA_HOURS = 24;
/** An open ticket older than this many hours is overdue. */
export const OVERDUE_HOURS = 48;

type Timed = Pick<RepairTicket, 'status' | 'durationHours'>;
type Urgent = Timed & Pick<RepairTicket, 'critical' | 'urgency'>;

export const isOpen = (ticket: Pick<RepairTicket, 'status'>) =>
  ticket.status !== 'closed' && ticket.status !== 'cancelled';

export const isOverdue = (ticket: Timed) => isOpen(ticket) && ticket.durationHours > OVERDUE_HOURS;

export const isClosedInSla = (ticket: Timed) =>
  ticket.status === 'closed' && ticket.durationHours <= SLA_HOURS;

/** Open, and either overdue or marked as urgent. */
export const needsAttention = (ticket: Urgent) =>
  isOpen(ticket) &&
  (isOverdue(ticket) ||
    Boolean(ticket.critical) ||
    ticket.urgency === 'เร่งด่วน' ||
    ticket.urgency === 'วิกฤต');

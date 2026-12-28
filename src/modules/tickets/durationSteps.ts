// Splits a ticket's elapsed time into its four working steps:
// waiting for a technician, repairing, waiting for inspection, and closing.
import type {
  TicketDurationStep,
  TicketDurationStepKey,
  TicketDurationStepState,
  TicketStatus,
} from './types';

export type DurationHistoryEntry = {
  fromStatus?: TicketStatus | null;
  toStatus: TicketStatus;
  at: Date;
};

export type DurationTicketInput = {
  status: TicketStatus;
  createdAt: Date;
  acceptedAt?: Date | null;
  closedAt?: Date | null;
  history: DurationHistoryEntry[];
  now?: Date;
};

const STEP_KEYS: TicketDurationStepKey[] = ['waiting', 'working', 'inspecting', 'closed'];

const PHASE_OF_STATUS: Record<TicketStatus, TicketDurationStepKey | null> = {
  waiting: 'waiting',
  accepted: 'working',
  repairing: 'working',
  waiting_parts: 'working',
  waiting_vendor: 'working',
  done: 'inspecting',
  need_replace: 'inspecting',
  waiting_inspect: 'inspecting',
  pending_cancel: null,
  closed: null,
  cancelled: null,
};

const validTime = (value: Date | null | undefined): Date | null =>
  value && !Number.isNaN(value.getTime()) ? value : null;

export function computeTicketDurationSteps(input: DurationTicketInput): {
  steps: TicketDurationStep[];
  totalSeconds: number;
} {
  const now = validTime(input.now) ?? new Date();
  const created = validTime(input.createdAt) ?? now;

  // A row without a previous status is the ticket's creation row, not a transition.
  const events: DurationHistoryEntry[] = input.history
    .filter((entry) => entry.fromStatus !== null)
    .map((entry) => ({ toStatus: entry.toStatus, at: validTime(entry.at) }))
    .filter((entry): entry is DurationHistoryEntry => entry.at !== null);

  // Legacy tickets were imported without transitions in the history table.
  const acceptedAt = validTime(input.acceptedAt);
  const firstLeaveWaiting = events.find(
    (event) => event.toStatus !== 'waiting' && event.toStatus !== 'pending_cancel'
  );
  if (acceptedAt && (!firstLeaveWaiting || firstLeaveWaiting.at > acceptedAt)) {
    events.push({ toStatus: 'accepted', at: acceptedAt });
  }
  const closedAt = validTime(input.closedAt);
  if (closedAt && !events.some((e) => e.toStatus === 'closed' || e.toStatus === 'cancelled')) {
    events.push({ toStatus: 'closed', at: closedAt });
  }
  events.sort((a, b) => a.at.getTime() - b.at.getTime());

  const closedEvent = events.find((event) => event.toStatus === 'closed');
  const cancelledEvent = events.find((event) => event.toStatus === 'cancelled');
  let end = now;
  if (input.status === 'closed') end = validTime(input.closedAt) ?? closedEvent?.at ?? now;
  else if (input.status === 'cancelled') end = cancelledEvent?.at ?? created;
  if (end.getTime() < created.getTime()) end = created;

  const seconds: Record<TicketDurationStepKey, number> = {
    waiting: 0,
    working: 0,
    inspecting: 0,
    closed: 0,
  };
  const reached: Record<TicketDurationStepKey, boolean> = {
    waiting: true,
    working: false,
    inspecting: false,
    closed: false,
  };

  let phase: TicketDurationStepKey | null = 'waiting';
  let cursor = created;

  const advance = (to: Date) => {
    if (!phase) return;
    const stop = Math.max(cursor.getTime(), Math.min(to.getTime(), end.getTime()));
    seconds[phase] += (stop - cursor.getTime()) / 1000;
    cursor = new Date(stop);
  };

  for (const event of events) {
    if (!phase || event.at.getTime() > end.getTime()) break;
    advance(event.at);
    if (event.toStatus === 'closed' || event.toStatus === 'cancelled') {
      phase = null;
      break;
    }
    if (event.toStatus === 'pending_cancel') continue;
    const next = PHASE_OF_STATUS[event.toStatus];
    if (next) {
      phase = next;
      reached[next] = true;
    }
  }
  if (phase) advance(end);

  const active: TicketDurationStepKey | null =
    input.status === 'closed' || input.status === 'cancelled' ? null : phase;

  const steps: TicketDurationStep[] = STEP_KEYS.map((key) => {
    let state: TicketDurationStepState;
    if (key === 'closed') state = input.status === 'closed' ? 'done' : 'pending';
    else if (active === key) state = 'active';
    else if (reached[key]) state = 'done';
    else state = 'pending';
    return { key, seconds: Math.max(0, Math.floor(seconds[key])), state };
  });

  const totalSeconds = steps.reduce((sum, step) => sum + step.seconds, 0);
  return { steps, totalSeconds };
}

import { describe, expect, test } from 'bun:test';

import { computeTicketDurationSteps } from '../src/modules/tickets/durationSteps';
import type { TicketStatus } from '../src/modules/tickets/types';

const at = (time: string) => new Date(`2026-12-27T${time}+07:00`);

const history = (...events: [TicketStatus, string][]) =>
  events.map(([toStatus, time]) => ({ fromStatus: undefined, toStatus, at: at(time) }));

const creationRow = (status: TicketStatus, time: string) => ({
  fromStatus: null,
  toStatus: status,
  at: at(time),
});

const sum = (steps: { seconds: number }[]) => steps.reduce((total, step) => total + step.seconds, 0);

describe('computeTicketDurationSteps', () => {
  test('a freshly reported ticket counts time in waiting and nothing else', () => {
    const created = at('09:00:00');
    const result = computeTicketDurationSteps({
      status: 'waiting',
      createdAt: created,
      history: history(['waiting', '09:00:00']),
      now: at('09:05:30'),
    });

    expect(result.steps).toEqual([
      { key: 'waiting', seconds: 330, state: 'active' },
      { key: 'working', seconds: 0, state: 'pending' },
      { key: 'inspecting', seconds: 0, state: 'pending' },
      { key: 'closed', seconds: 0, state: 'pending' },
    ]);
    expect(result.totalSeconds).toBe(330);
  });

  test('an accepted ticket counts waiting until acceptance and then works', () => {
    const result = computeTicketDurationSteps({
      status: 'repairing',
      createdAt: at('09:00:00'),
      history: history(['waiting', '09:00:00'], ['accepted', '09:10:00'], ['repairing', '09:12:00']),
      now: at('10:00:00'),
    });

    expect(result.steps.map((s) => [s.key, s.seconds, s.state])).toEqual([
      ['waiting', 600, 'done'],
      ['working', 3000, 'active'],
      ['inspecting', 0, 'pending'],
      ['closed', 0, 'pending'],
    ]);
    expect(result.totalSeconds).toBe(sum(result.steps));
    expect(result.totalSeconds).toBe(3600);
  });

  test('rework after a rejected inspection goes back into working, and closing is instant', () => {
    const result = computeTicketDurationSteps({
      status: 'closed',
      createdAt: at('09:00:00'),
      closedAt: at('10:10:00'),
      history: history(
        ['waiting', '09:00:00'],
        ['accepted', '09:10:00'],
        ['repairing', '09:12:00'],
        ['waiting_parts', '09:30:00'],
        ['repairing', '09:40:00'],
        ['done', '09:50:00'],
        ['waiting_inspect', '09:55:00'],
        ['repairing', '10:00:00'],
        ['done', '10:05:00'],
        ['waiting_inspect', '10:08:00'],
        ['closed', '10:10:00']
      ),
      now: at('12:00:00'),
    });

    expect(result.steps).toEqual([
      { key: 'waiting', seconds: 600, state: 'done' },
      { key: 'working', seconds: 2700, state: 'done' },
      { key: 'inspecting', seconds: 900, state: 'done' },
      { key: 'closed', seconds: 0, state: 'done' },
    ]);
    expect(result.totalSeconds).toBe(4200);
  });

  test('a cancelled ticket stops the clock and has no active step', () => {
    const result = computeTicketDurationSteps({
      status: 'cancelled',
      createdAt: at('09:00:00'),
      history: history(['waiting', '09:00:00'], ['accepted', '09:05:00'], ['cancelled', '09:20:00']),
      now: at('12:00:00'),
    });

    expect(result.steps).toEqual([
      { key: 'waiting', seconds: 300, state: 'done' },
      { key: 'working', seconds: 900, state: 'done' },
      { key: 'inspecting', seconds: 0, state: 'pending' },
      { key: 'closed', seconds: 0, state: 'pending' },
    ]);
    expect(result.totalSeconds).toBe(1200);
  });

  test('a ticket held for cancel approval keeps counting in its previous step', () => {
    const result = computeTicketDurationSteps({
      status: 'pending_cancel',
      createdAt: at('09:00:00'),
      history: history(
        ['waiting', '09:00:00'],
        ['accepted', '09:05:00'],
        ['repairing', '09:10:00'],
        ['pending_cancel', '09:30:00']
      ),
      now: at('09:40:00'),
    });

    expect(result.steps.map((s) => [s.key, s.seconds, s.state])).toEqual([
      ['waiting', 300, 'done'],
      ['working', 2100, 'active'],
      ['inspecting', 0, 'pending'],
      ['closed', 0, 'pending'],
    ]);
    expect(result.totalSeconds).toBe(2400);
  });

  test('legacy closed tickets fall back to accepted_at and closed_at', () => {
    const result = computeTicketDurationSteps({
      status: 'closed',
      createdAt: at('09:00:00'),
      acceptedAt: at('09:30:00'),
      closedAt: at('11:30:00'),
      history: [creationRow('closed', '09:00:00')],
      now: at('12:00:00'),
    });

    expect(result.steps).toEqual([
      { key: 'waiting', seconds: 1800, state: 'done' },
      { key: 'working', seconds: 7200, state: 'done' },
      { key: 'inspecting', seconds: 0, state: 'pending' },
      { key: 'closed', seconds: 0, state: 'done' },
    ]);
    expect(result.totalSeconds).toBe(9000);
  });

  test('a legacy cancelled ticket without a cancel timestamp stops at creation', () => {
    const result = computeTicketDurationSteps({
      status: 'cancelled',
      createdAt: at('09:00:00'),
      history: [creationRow('cancelled', '09:00:00')],
      now: at('12:00:00'),
    });

    expect(result.totalSeconds).toBe(0);
    expect(result.steps.every((step) => step.state !== 'active')).toBe(true);
  });

  test('legacy open tickets fall back to accepted_at and count to now', () => {
    const result = computeTicketDurationSteps({
      status: 'accepted',
      createdAt: at('09:00:00'),
      acceptedAt: at('09:30:00'),
      history: [creationRow('accepted', '09:00:00')],
      now: at('10:00:00'),
    });

    expect(result.steps.map((s) => [s.key, s.seconds, s.state])).toEqual([
      ['waiting', 1800, 'done'],
      ['working', 1800, 'active'],
      ['inspecting', 0, 'pending'],
      ['closed', 0, 'pending'],
    ]);
    expect(result.totalSeconds).toBe(sum(result.steps));
  });
});

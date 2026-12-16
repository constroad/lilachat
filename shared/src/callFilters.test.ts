import { describe, expect, it } from 'vitest';
import { filterCalls, upcomingCalls } from './callFilters.js';
import type { CallHistoryEntry } from './callHistory.js';
import type { AgendaEvent } from './tiposDeAgenda.js';

const line = (valor: string, mine = false, more: Partial<CallHistoryEntry> = {}): CallHistoryEntry => ({ chatId: 'c1', seq: 1, at: '2026-12-16T13:00:00.000Z', valor, mine, title: 'Ana Torres', phone: '999888777', ...more });
const NOW = Date.parse('2026-12-16T15:00:00.000Z');
const event = (id: string, startsAt: string, call: AgendaEvent['call'] = { video: false }): AgendaEvent => ({ id, chatId: 'c1', title: id, startsAt, rsvpSummary: {} as AgendaEvent['rsvpSummary'], myRsvp: null, mio: true, call });

describe('filterCalls', () => {
  const answered = line('voz:42');
  const missed = line('voz:perdida');
  const unanswered = line('voz:perdida', true);

  it('«Todas» keeps every call and drops a line that is not one', () => {
    expect(filterCalls([answered, missed, unanswered, line('otra-cosa')], 'all')).toEqual([answered, missed, unanswered]);
  });

  it('«Perdidas» keeps the ones I did not answer, not mine that nobody answered', () => {
    expect(filterCalls([answered, missed, unanswered], 'missed')).toEqual([missed]);
  });

  it('«Programadas» has no past calls', () => {
    expect(filterCalls([answered, missed], 'scheduled')).toEqual([]);
  });
});

describe('upcomingCalls', () => {
  it('only the scheduled calls that are not over, the soonest first', () => {
    const tomorrow = event('mañana', '2026-12-17T15:00:00.000Z');
    const now = event('ahora', '2026-12-16T14:30:00.000Z');
    const over = event('pasó', '2026-12-16T12:00:00.000Z');
    const meeting = { ...event('reunión', '2026-12-17T15:00:00.000Z'), call: undefined };
    expect(upcomingCalls([tomorrow, over, meeting, now], NOW).map((one) => one.id)).toEqual(['ahora', 'mañana']);
  });
});

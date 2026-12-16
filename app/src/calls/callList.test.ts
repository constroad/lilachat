import { describe, expect, it } from 'vitest';
import type { AgendaEvent, CallHistoryEntry } from '@lilachat/shared';
import { callSections } from './callList';

const line = (valor: string, mine = false, more: Partial<CallHistoryEntry> = {}): CallHistoryEntry => ({ chatId: 'c1', seq: 1, at: '2026-12-16T13:00:00.000Z', valor, mine, title: 'Ana Torres', phone: '999888777', ...more });
const NOW = Date.parse('2026-12-16T15:00:00.000Z');
const event = (id: string, startsAt: string, call: AgendaEvent['call'] = { video: false }): AgendaEvent => ({ id, chatId: 'c1', title: id, startsAt, rsvpSummary: {} as AgendaEvent['rsvpSummary'], myRsvp: null, mio: true, call });

describe('callSections', () => {
  const calls = [line('voz:42'), line('voz:perdida')];
  const scheduled = [event('mañana', '2026-12-17T15:00:00.000Z')];

  it('«Todas»: the past calls and, under their label, the scheduled ones', () => {
    const sections = callSections({ calls, scheduled, filter: 'all', now: NOW });
    expect(sections.map((section) => [section.title, section.rows.length])).toEqual([[null, 2], ['Programadas', 1]]);
  });

  it('«Perdidas» has no scheduled calls, «Programadas» only them and without repeating the label', () => {
    expect(callSections({ calls, scheduled, filter: 'missed', now: NOW }).map((section) => section.rows.length)).toEqual([1, 0]);
    const only = callSections({ calls, scheduled, filter: 'scheduled', now: NOW });
    expect(only.map((section) => [section.title, section.rows.length])).toEqual([[null, 0], [null, 1]]);
  });
});

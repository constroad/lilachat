import { describe, expect, it } from 'vitest';
import type { AgendaEvent, CallHistoryEntry } from '@lilachat/shared';
import { answerShape, callSections, drawableCallsPage } from './callList';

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

/** José's phone 31/12 12:51: a kept page with `scheduled` and no `calls` crashed the tab («Algo se rompió») three times in 7 s. */
describe('drawableCallsPage', () => {
  it('reproduces the crash: the raw page without `calls` cannot be listed', () => {
    const broken = { scheduled: [] } as unknown as { calls: CallHistoryEntry[]; scheduled: AgendaEvent[] };
    expect(() => callSections({ ...broken, filter: 'all', now: NOW })).toThrow(TypeError);
  });

  it('nothing kept yet is still loading', () => {
    expect(drawableCallsPage(undefined)).toBeNull();
  });

  it('a whole page is drawn as it is', () => {
    const page = { calls: [line('voz:42')], scheduled: [event('mañana', '2026-12-17T15:00:00.000Z')] };
    expect(drawableCallsPage(page)).toEqual({ page, whole: true });
  });

  it('a page missing a list draws it empty and says it is not whole, so the screen asks again', () => {
    const shown = drawableCallsPage({ scheduled: [event('mañana', '2026-12-17T15:00:00.000Z')] });
    expect(shown?.whole).toBe(false);
    expect(shown?.page.calls).toEqual([]);
    expect(shown?.page.scheduled).toHaveLength(1);
    expect(() => callSections({ ...shown!.page, filter: 'all', now: NOW })).not.toThrow();
    expect(drawableCallsPage({ calls: [line('voz:42')] })).toEqual({ page: { calls: [line('voz:42')], scheduled: [] }, whole: false });
  });

  it('a copy that is not a page at all (null, a list, text) draws empty', () => {
    for (const value of [null, [], 'x', 3]) expect(drawableCallsPage(value)).toEqual({ page: { calls: [], scheduled: [] }, whole: false });
  });
});

describe('answerShape', () => {
  it('names what came instead of the list, never its content', () => {
    expect(answerShape({})).toBe('empty object');
    expect(answerShape({ message: 'secret text', status: 'ok' })).toBe('keys: message, status');
    expect(answerShape({ calls: null })).toBe('keys: calls (null)');
    expect(answerShape(null)).toBe('null');
    expect(answerShape([1])).toBe('array');
  });
});

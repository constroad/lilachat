import { describe, expect, it } from 'vitest';
import { callDirection, callLineText, callLinesOf, isGroupCall, type CallHistoryEntry } from './callHistory.js';

/** Pending 38 (José, 21/10): «Llamadas» in the web's rail, built from each chat's call lines. */
describe('call history', () => {
  it('who called and whether it was answered decide the direction', () => {
    expect(callDirection({ valor: 'voz:42', mine: true })).toBe('outgoing');
    expect(callDirection({ valor: 'video:42', mine: false })).toBe('incoming');
    expect(callDirection({ valor: 'voz:perdida', mine: false })).toBe('missed');
    expect(callDirection({ valor: 'video:perdida', mine: true })).toBe('unanswered');
  });

  it('a line that is not a call says nothing', () => {
    expect(callDirection({ valor: 'cualquier-cosa', mine: true })).toBeNull();
    expect(callDirection({ valor: undefined, mine: false })).toBeNull();
  });
});

const line = (valor: string, mine = false, more: Partial<CallHistoryEntry> = {}): CallHistoryEntry => ({ chatId: 'c1', seq: 1, at: '2026-12-16T13:00:00.000Z', valor, mine, title: 'Ana Torres', phone: '999888777', ...more });

describe('callLineText', () => {
  it('says who called and how long it lasted', () => {
    expect(callLineText(line('voz:240'))).toBe('Entrante · 4 min');
    expect(callLineText(line('voz:725', true))).toBe('Saliente · 12 min');
    expect(callLineText(line('voz:42'))).toBe('Entrante · 42 s');
    expect(callLineText(line('voz:3900'))).toBe('Entrante · 1 h 5 min');
    expect(callLineText(line('voz:3600'))).toBe('Entrante · 1 h');
  });

  it('or what happened with it', () => {
    expect(callLineText(line('voz:perdida'))).toBe('Perdida');
    expect(callLineText(line('voz:perdida', true))).toBe('Sin respuesta');
  });

  it('a group call says how many took part', () => {
    expect(callLineText(line('video:300:g6'))).toBe('Videollamada · 6 personas');
    expect(callLineText(line('voz:300:g1'))).toBe('Llamada grupal · 1 persona');
  });
});

describe('isGroupCall', () => {
  it('the known chat decides; without it, a line without the other person’s phone is a group’s', () => {
    expect(isGroupCall(line('voz:42', false, { phone: null }), 'direct')).toBe(false);
    expect(isGroupCall(line('voz:42'), 'group')).toBe(true);
    expect(isGroupCall(line('voz:42', false, { phone: null }))).toBe(true);
    expect(isGroupCall(line('voz:42'))).toBe(false);
  });
});

/** 31/12: a 2xx without `calls` was kept as a page and took the APK's «Llamadas» down. */
describe('callLinesOf', () => {
  it('the lines of a whole answer, as they came', () => {
    const calls = [{ chatId: 'c1', seq: 1, at: '2026-12-31T17:00:00.000Z', valor: 'voz:42', mine: true, title: null, phone: null }];
    expect(callLinesOf({ calls })).toBe(calls);
    expect(callLinesOf({ calls: [] })).toEqual([]);
  });

  it('an answer without its list is none: empty body, another shape, null or not an object', () => {
    expect(callLinesOf({})).toBeNull();
    expect(callLinesOf({ calls: null })).toBeNull();
    expect(callLinesOf({ calls: 'x' })).toBeNull();
    expect(callLinesOf({ message: 'ok' })).toBeNull();
    expect(callLinesOf(null)).toBeNull();
    expect(callLinesOf(undefined)).toBeNull();
    expect(callLinesOf([])).toBeNull();
  });
});

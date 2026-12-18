import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootReport, forgetBootTrace, LATE_TRACE_MS, markBoot, sendBootTrace, type BootMark } from './bootTrace';

/** José 17/12: the PWA took 40 s to show the chats on his phone and nothing said where. */
describe('the trace of a slow opening', () => {
  const seen = (entries: [BootMark, number][]) => new Map(entries);

  it('a quick one sends nothing', () => {
    expect(bootReport(seen([['renewal-ok', 900], ['rows', 2_300]]), 2_400)).toBeNull();
  });

  it('a slow one goes in the order things happened', () => {
    expect(bootReport(seen([['rows', 41_000], ['renewal-ok', 1_200], ['list-failed', 31_000], ['visible', 40_500]]), 41_100)).toEqual({ 'renewal-ok': 1_200, 'list-failed': 31_000, visible: 40_500, rows: 41_000 });
  });

  it('without chats it waits, and gives up at 90 s with what there is', () => {
    expect(bootReport(seen([['renewal-ok', 1_000]]), 20_000)).toBeNull();
    expect(bootReport(seen([['renewal-ok', 1_000]]), 90_000)).toEqual({ 'renewal-ok': 1_000 });
  });
});

/** 17/12: the first line left at the chats, before the base's write, a space's list or a chat's messages. */
describe('the late line of a slow opening', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    forgetBootTrace();
  });

  it('goes once more with what came after the chats', () => {
    vi.useFakeTimers();
    const posted: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => posted.push(String(init?.body))));
    vi.spyOn(performance, 'now').mockReturnValue(6_200);
    markBoot('rows');
    sendBootTrace(false);
    markBoot('messages');
    vi.advanceTimersByTime(LATE_TRACE_MS);
    expect(posted).toHaveLength(2);
    expect(JSON.parse(posted[0] ?? '{}').marks).toEqual({ rows: 6_200 });
    expect(Object.keys(JSON.parse(posted[1] ?? '{}').marks)).toEqual(['rows', 'messages']);
  });
});

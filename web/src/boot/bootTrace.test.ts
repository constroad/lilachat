import { describe, expect, it } from 'vitest';
import { bootReport, type BootMark } from './bootTrace';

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

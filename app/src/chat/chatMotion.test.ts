import { describe, expect, it } from 'vitest';
import { CHAT_PUSH, RISE, nextRisePhase, riseDelaysAtOpen, risesOnMount } from './chatMotion';

/**
 * One UI motion of the chat (José 15/12, prototype `out_o9/v5`): the chat
 * pushes in, and the messages on screen when it opens rise one after the
 * other — never the ones that arrive later or load while paging.
 */
describe('the prototype curves', () => {
  it('opening: rises 12 dp in 280 ms (Claude Code); rise: 10 dp, 360 ms, 35 ms apart, at most 10', () => {
    expect(CHAT_PUSH).toMatchObject({ rise: 12, durationMs: 280 });
    expect(RISE).toMatchObject({ distance: 10, durationMs: 360, staggerMs: 35, maxItems: 10 });
  });
});

describe('riseDelaysAtOpen', () => {
  it('staggers the cells top to bottom, 35 ms apart', () => {
    expect([...riseDelaysAtOpen(['a', 'b', 'c'])]).toEqual([
      ['a', 0],
      ['b', 35],
      ['c', 70],
    ]);
  });

  it('only the last 10: the conversation opens at its end', () => {
    const keys = Array.from({ length: 14 }, (_, index) => `k${index}`);
    const delays = riseDelaysAtOpen(keys);
    expect(delays.size).toBe(10);
    expect(delays.has('k3')).toBe(false);
    expect(delays.get('k4')).toBe(0);
    expect(delays.get('k13')).toBe(315);
  });

  it('an empty chat rises nothing', () => {
    expect(riseDelaysAtOpen([]).size).toBe(0);
  });
});

describe('nextRisePhase', () => {
  it('arms while the list is placed out of sight with its rows', () => {
    expect(nextRisePhase('idle', { hasRows: true, revealed: false })).toBe('armed');
  });

  it('an empty chat, or the render before the list hides itself, does not arm', () => {
    expect(nextRisePhase('idle', { hasRows: false, revealed: true })).toBe('idle');
    expect(nextRisePhase('idle', { hasRows: true, revealed: true })).toBe('idle');
  });

  it('goes when the armed list shows', () => {
    expect(nextRisePhase('armed', { hasRows: true, revealed: false })).toBe('armed');
    expect(nextRisePhase('armed', { hasRows: true, revealed: true })).toBe('go');
  });

  it('plays once: hiding again (a window of the chat) does not replay it', () => {
    expect(nextRisePhase('go', { hasRows: true, revealed: false })).toBe('go');
    expect(nextRisePhase('go', { hasRows: true, revealed: true })).toBe('go');
  });
});

describe('risesOnMount', () => {
  const delays = riseDelaysAtOpen(['a', 'b']);

  it('a cell drawn while the opening is armed and among the last ones rises', () => {
    expect(risesOnMount('armed', delays, 'b')).toBe(true);
  });

  it('a cell above the last ones, a new message or a page loaded later does not', () => {
    expect(risesOnMount('armed', delays, 'older')).toBe(false);
    expect(risesOnMount('go', delays, 'a')).toBe(false);
    expect(risesOnMount('idle', delays, 'a')).toBe(false);
  });
});

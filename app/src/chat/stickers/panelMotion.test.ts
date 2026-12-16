import { describe, expect, it } from 'vitest';
import { ITEM_RISE, MAX_STAGGERED, riseDelayMs, SHEET_RISE } from './panelMotion';

describe('riseDelayMs (One UI stickers panel)', () => {
  it('staggers the first ten items 35 ms apart, from zero', () => {
    expect(riseDelayMs(0)).toBe(0);
    expect(riseDelayMs(1)).toBe(35);
    expect(riseDelayMs(MAX_STAGGERED - 1)).toBe(315);
  });

  it('the eleventh and later items show without moving', () => {
    expect(riseDelayMs(MAX_STAGGERED)).toBeNull();
    expect(riseDelayMs(40)).toBeNull();
  });

  it('nothing moves with reduced motion', () => {
    expect(riseDelayMs(0, true)).toBeNull();
    expect(riseDelayMs(3, true)).toBeNull();
  });

  it('a nonsense index does not move', () => {
    expect(riseDelayMs(-1)).toBeNull();
    expect(riseDelayMs(1.5)).toBeNull();
  });

  it('keeps the prototype curves', () => {
    expect(SHEET_RISE).toEqual({ durationMs: 320, offset: 40 });
    expect(ITEM_RISE).toEqual({ durationMs: 340, offset: 10, stepMs: 35 });
  });
});

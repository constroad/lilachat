import { describe, expect, it } from 'vitest';
import { MAX_STAGGERED, RISE_CLASS, riseOf } from './panelMotion';

describe('riseOf (One UI stickers panel, web)', () => {
  it('the first item rises at once, the next ones 35 ms apart', () => {
    expect(riseOf(0)).toEqual({ className: RISE_CLASS, style: undefined });
    expect(riseOf(1)).toEqual({ className: RISE_CLASS, style: { animationDelay: '35ms' } });
    expect(riseOf(MAX_STAGGERED - 1).style).toEqual({ animationDelay: '315ms' });
  });

  it('the eleventh and later items show without moving', () => {
    expect(riseOf(MAX_STAGGERED)).toEqual({ className: '' });
    expect(riseOf(99)).toEqual({ className: '' });
  });

  it('a nonsense index does not move', () => {
    expect(riseOf(-1)).toEqual({ className: '' });
    expect(riseOf(0.5)).toEqual({ className: '' });
  });
});

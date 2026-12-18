import { describe, expect, it } from 'vitest';
import { strokePathOf, strokeWidthOf } from './strokePath';

/** A line drawn on the APK, over a sticker or a photo (José 17/12). */
describe('strokePath', () => {
  it('turns the fractions into the points of the box it is drawn in', () => {
    expect(strokePathOf([{ x: 0, y: 0 }, { x: 0.5, y: 1 }], { width: 200, height: 100 })).toBe('M0.0 0.0 L100.0 100.0');
  });
  it('a single point is a dot, not an empty path', () => {
    expect(strokePathOf([{ x: 0.5, y: 0.5 }], { width: 10, height: 10 })).toBe('M5.0 5.0 L5.0 5.0');
  });
  it('the width goes by the shorter side, as the photo that is sent', () => {
    expect(strokeWidthOf(0.01, { width: 400, height: 300 })).toBe(3);
  });
});

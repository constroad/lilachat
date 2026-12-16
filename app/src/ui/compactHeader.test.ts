import { describe, expect, it } from 'vitest';
import { barTitleOpacity, collapseProgress, LARGE_TITLE_FALLBACK_DP, largeTitleLook, switcherOpacity, unreadLine } from './compactHeader';

const TITLE_DP = 90;
/** Every dp of a slow drag from the top to well past the title. */
const offsets = Array.from({ length: 200 }, (_, dp) => dp);

describe('collapseProgress', () => {
  it('follows the finger dp by dp: no step bigger than one dp of the title (the 15/12 jump was 0 → 1 at 48 dp)', () => {
    // Arrange
    const progress = offsets.map((dp) => collapseProgress(dp, TITLE_DP));
    // Act
    const steps = progress.slice(1).map((value, index) => value - progress[index]!);
    // Assert
    expect(Math.max(...steps)).toBeLessThanOrEqual(1 / TITLE_DP + 1e-9);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
  });

  it('goes back exactly the way it came: the same offset gives the same look up or down (no hysteresis)', () => {
    const down = offsets.map((dp) => collapseProgress(dp, TITLE_DP));
    const up = [...offsets].reverse().map((dp) => collapseProgress(dp, TITLE_DP)).reverse();
    expect(up).toEqual(down);
  });

  it('is 0 at the top and on the pull-to-refresh overscroll, 1 once the title is gone', () => {
    expect(collapseProgress(0, TITLE_DP)).toBe(0);
    expect(collapseProgress(-40, TITLE_DP)).toBe(0);
    expect(collapseProgress(TITLE_DP, TITLE_DP)).toBe(1);
    expect(collapseProgress(5000, TITLE_DP)).toBe(1);
  });

  it('uses the fallback height before the title is measured, and ignores a broken offset', () => {
    expect(collapseProgress(LARGE_TITLE_FALLBACK_DP / 2, 0)).toBeCloseTo(0.5);
    expect(collapseProgress(Number.NaN, TITLE_DP)).toBe(0);
  });
});

describe('the bar and the title cross-fade', () => {
  const steps = (values: number[]) => values.slice(1).map((value, index) => Math.abs(value - values[index]!));
  const progress = offsets.map((dp) => collapseProgress(dp, TITLE_DP));

  it('moves every opacity a little per dp, never in one jump', () => {
    for (const curve of [barTitleOpacity, switcherOpacity, (p: number) => largeTitleLook(p).opacity, (p: number) => largeTitleLook(p).scale]) {
      expect(Math.max(...steps(progress.map(curve)))).toBeLessThan(0.05);
    }
  });

  it('never shows the switcher and «Chats» both at full strength', () => {
    for (const p of progress) expect(switcherOpacity(p) + barTitleOpacity(p)).toBeLessThanOrEqual(1);
  });

  it('starts large with the switcher and ends compact with «Chats»', () => {
    expect([largeTitleLook(0).opacity, switcherOpacity(0), barTitleOpacity(0)]).toEqual([1, 1, 0]);
    expect([largeTitleLook(1).opacity, switcherOpacity(1), barTitleOpacity(1)]).toEqual([0, 0, 1]);
  });
});

describe('unreadLine', () => {
  it('says how many chats wait', () => {
    expect(unreadLine(5)).toBe('5 sin leer');
    expect(unreadLine(1)).toBe('1 sin leer');
  });

  it('says everything is read instead of «0 sin leer»', () => {
    expect(unreadLine(0)).toBe('Todo leído');
  });
});

import { describe, expect, it } from 'vitest';
import {
  HEADER_FOLD_DP,
  MOTION_MS,
  THUMB_STAGGER_MAX,
  THUMB_STAGGER_MS,
  UPLOAD_BLUR_DP,
  arrivedKeys,
  bezierAt,
  cssEasing,
  cssMotion,
  flightFrom,
  headerFoldLook,
  headerFoldProgress,
  messageEnterFrom,
  motionDuration,
  shouldAnimateArrival,
  thumbEnterDelay,
  uploadVisual,
} from './chatMotion.js';

describe('measured timings', () => {
  it('nothing lasts longer than the slowest measured movement (the picture flight, 320 ms)', () => {
    for (const ms of Object.values(MOTION_MS)) expect(ms).toBeLessThanOrEqual(320);
  });
  it('what leaves is faster than what arrives', () => {
    expect(MOTION_MS.screenExit).toBeLessThan(MOTION_MS.screenEnter);
    expect(MOTION_MS.sheetOut).toBeLessThan(MOTION_MS.sheetIn);
    expect(MOTION_MS.thumbOut).toBeLessThan(MOTION_MS.thumbIn);
  });
  it('reduced motion makes every duration zero', () => {
    expect(motionDuration('screenEnter', true)).toBe(0);
    expect(motionDuration('screenEnter', false)).toBe(280);
  });
});

describe('curves', () => {
  it('writes CSS', () => {
    expect(cssEasing('decelerate')).toBe('cubic-bezier(0.05, 0.7, 0.1, 1)');
    expect(cssMotion('sheetIn')).toBe('240ms cubic-bezier(0.05, 0.7, 0.1, 1)');
  });
  it('decelerate covers most of the way early, accelerate late', () => {
    expect(bezierAt('decelerate', 0.3)).toBeGreaterThan(0.75);
    expect(bezierAt('accelerate', 0.3)).toBeLessThan(0.15);
    expect(bezierAt('standard', 0)).toBe(0);
    expect(bezierAt('standard', 1)).toBe(1);
  });
  it('never goes backwards', () => {
    let last = 0;
    for (let i = 1; i <= 50; i++) {
      const y = bezierAt('decelerate', i / 50);
      expect(y).toBeGreaterThanOrEqual(last);
      last = y;
    }
  });
});

describe('b) chat header fold', () => {
  it('follows the scroll and stops at 1', () => {
    expect(headerFoldProgress(0)).toBe(0);
    expect(headerFoldProgress(HEADER_FOLD_DP / 2)).toBe(0.5);
    expect(headerFoldProgress(5000)).toBe(1);
    expect(headerFoldProgress(-30)).toBe(0);
    expect(headerFoldProgress(Number.NaN)).toBe(0);
  });
  it('open at the top, folded at the end, subtitle gone before the divider shows', () => {
    expect(headerFoldLook(0)).toEqual({ subtitleOpacity: 1, subtitleShiftDp: -0, titleScale: 1, dividerOpacity: 0 });
    const folded = headerFoldLook(1);
    expect(folded.subtitleOpacity).toBe(0);
    expect(folded.dividerOpacity).toBe(1);
    expect(headerFoldLook(0.6).subtitleOpacity).toBe(0);
    expect(headerFoldLook(0.5).dividerOpacity).toBe(0);
  });
});

describe('c) thumbnails', () => {
  it('only the newly picked arrive, in order', () => {
    expect(arrivedKeys(['a', 'b'], ['a', 'b', 'c', 'd'])).toEqual(['c', 'd']);
    expect(arrivedKeys(['a', 'b'], ['b'])).toEqual([]);
  });
  it('staggers a pick, with a cap', () => {
    expect(thumbEnterDelay(0)).toBe(0);
    expect(thumbEnterDelay(1)).toBe(THUMB_STAGGER_MS);
    expect(thumbEnterDelay(40)).toBe(THUMB_STAGGER_MAX * THUMB_STAGGER_MS);
    expect(thumbEnterDelay(-1)).toBe(0);
  });
});

describe('d) upload', () => {
  it('blurred at the start, sharper as it climbs, plain once sent', () => {
    expect(uploadVisual('sending', 0).blurDp).toBe(UPLOAD_BLUR_DP);
    expect(uploadVisual('sending', 0.5).blurDp).toBe(UPLOAD_BLUR_DP / 2);
    expect(uploadVisual('sending', 2).blurDp).toBe(0);
    expect(uploadVisual('sent', 0)).toEqual({ blurDp: 0, ring: false, retry: false, scrim: 0 });
  });
  it('a failure shows the retry and never looks sent', () => {
    const failed = uploadVisual('failed', 0.9);
    expect(failed.retry).toBe(true);
    expect(failed.blurDp).toBeGreaterThan(0);
    expect(uploadVisual('sending', 0.4).retry).toBe(false);
  });
});

describe('e) new messages', () => {
  const base = { opening: false, atEnd: true, arrived: 1, reducedMotion: false };
  it('a live message at the end rises', () => {
    expect(shouldAnimateArrival(base)).toBe(true);
  });
  it('not on opening, not while reading history, not a catch-up, not with reduced motion', () => {
    expect(shouldAnimateArrival({ ...base, opening: true })).toBe(false);
    expect(shouldAnimateArrival({ ...base, atEnd: false })).toBe(false);
    expect(shouldAnimateArrival({ ...base, arrived: 12 })).toBe(false);
    expect(shouldAnimateArrival({ ...base, arrived: 0 })).toBe(false);
    expect(shouldAnimateArrival({ ...base, reducedMotion: true })).toBe(false);
  });
  it('own messages come up from the composer, others also from their side', () => {
    expect(messageEnterFrom(true).shiftXDp).toBe(0);
    expect(messageEnterFrom(false).shiftXDp).toBeLessThan(0);
  });
});

describe("e') send flight", () => {
  const bubble = { x: 100, y: 300, width: 240, height: 60 };
  it('starts where the composer text was and ends at zero offset', () => {
    const from = flightFrom({ x: 20, y: 700, width: 280, height: 60 }, bubble);
    expect(from).toEqual({ dx: -60, dy: 400, scale: 1 });
  });
  it('a thumbnail grows into its picture', () => {
    expect(flightFrom({ x: 20, y: 650, width: 60, height: 60 }, { x: 140, y: 400, width: 200, height: 200 })?.scale).toBe(0.3);
  });
  it('without a measure, or a stale one, it does not fly', () => {
    expect(flightFrom(null, bubble)).toBeNull();
    expect(flightFrom({ x: 0, y: 5000, width: 10, height: 10 }, bubble)).toBeNull();
    expect(flightFrom({ x: 0, y: 0, width: 0, height: 0 }, bubble)).toBeNull();
  });
});

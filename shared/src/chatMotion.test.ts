import { describe, expect, it } from 'vitest';
import {
  HEADER_FOLD_DP,
  MOTION_MS,
  THUMB_STAGGER_MAX,
  THUMB_STAGGER_MS,
  UPLOAD_OPACITY,
  arrivedKeys,
  bezierAt,
  cssEasing,
  cssMotion,
  flightAt,
  flightEnd,
  flightStart,
  headerFoldLook,
  headerFoldProgress,
  messageEnterFrom,
  motionDuration,
  shouldAnimateArrival,
  textFlies,
  thumbEnterDelay,
  uploadVisual,
} from './chatMotion.js';

describe('measured timings', () => {
  it('nothing lasts longer than the slowest measured movement (320 ms)', () => {
    for (const ms of Object.values(MOTION_MS)) expect(ms).toBeLessThanOrEqual(320);
  });
  it('what leaves is faster than what arrives', () => {
    expect(MOTION_MS.screenExit).toBeLessThan(MOTION_MS.screenEnter);
    expect(MOTION_MS.sheetOut).toBeLessThan(MOTION_MS.sheetIn);
    expect(MOTION_MS.thumbOut).toBeLessThan(MOTION_MS.thumbIn);
  });
  it('reduced motion makes every duration zero', () => {
    expect(motionDuration('screenEnter', true)).toBe(0);
    expect(motionDuration('screenEnter', false)).toBe(300);
  });
});

describe('curves', () => {
  it('writes CSS', () => {
    expect(cssEasing('decelerate')).toBe('cubic-bezier(0.22, 0.61, 0.36, 1)');
    expect(cssMotion('sheetIn')).toBe('240ms cubic-bezier(0.22, 0.61, 0.36, 1)');
  });
  it('what arrives is seen moving: not past a third of the way in its first two frames', () => {
    const twoFrames = 33 / MOTION_MS.messageIn;
    expect(bezierAt('decelerate', twoFrames)).toBeLessThan(0.34);
    expect(bezierAt('decelerate', 0.5)).toBeGreaterThan(0.7);
    expect(bezierAt('accelerate', 0.3)).toBeLessThan(0.15);
    expect(bezierAt('standard', 0)).toBe(0);
    expect(bezierAt('standard', 1)).toBe(1);
  });
  it('one\'s own message climbs as in the video (positions read frame by frame, ±12 %)', () => {
    const read: [number, number][] = [[33, 0.05], [67, 0.13], [100, 0.33], [133, 0.55], [167, 0.73], [200, 0.85]];
    for (const [ms, covered] of read) expect(Math.abs(bezierAt('standard', ms / MOTION_MS.sendFlight) - covered)).toBeLessThan(0.12);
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
    expect(headerFoldLook(0)).toEqual({ subtitleOpacity: 1, subtitleShiftDp: -0, titleScale: 1, titleShiftDp: 0, pictureScale: 1, dividerOpacity: 0 });
    const folded = headerFoldLook(1);
    expect(folded.subtitleOpacity).toBe(0);
    expect(folded.dividerOpacity).toBe(1);
    expect(folded.titleShiftDp).toBeGreaterThan(0);
    expect(folded.pictureScale).toBeLessThan(1);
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
  it('half there at the start, clearer as it climbs, full and in its size once sent', () => {
    expect(uploadVisual('sending', 0).opacity).toBe(UPLOAD_OPACITY);
    expect(uploadVisual('sending', 0.5).opacity).toBeGreaterThan(UPLOAD_OPACITY);
    expect(uploadVisual('sending', 2).opacity).toBeLessThan(1);
    expect(uploadVisual('sent', 0)).toEqual({ opacity: 1, scale: 1, ring: false, retry: false });
  });
  it('a failure shows the retry and never looks sent', () => {
    expect(uploadVisual('failed', 0.9)).toMatchObject({ retry: true, opacity: UPLOAD_OPACITY });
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

describe("e') the sent text flies", () => {
  const plain = { text: 'Llegó el camión', quoting: false, withPhotos: false, reducedMotion: false };
  it('a plain short text flies', () => {
    expect(textFlies(plain)).toBe(true);
  });
  it('a quote, photos, a link, a very long text, nothing, or reduced motion do not', () => {
    expect(textFlies({ ...plain, quoting: true })).toBe(false);
    expect(textFlies({ ...plain, withPhotos: true })).toBe(false);
    expect(textFlies({ ...plain, text: 'mira https://obrix.constroad.com' })).toBe(false);
    expect(textFlies({ ...plain, text: 'a'.repeat(281) })).toBe(false);
    expect(textFlies({ ...plain, text: '1\n2\n3\n4\n5\n6\n7' })).toBe(false);
    expect(textFlies({ ...plain, text: '  ' })).toBe(false);
    expect(textFlies({ ...plain, reducedMotion: true })).toBe(false);
  });
  const start = flightStart({ field: { x: 120, y: 6, width: 180, height: 50 }, fieldPadTop: 12, bubblePadX: 12, bubblePadTop: 8 });
  const end = flightEnd({ frameWidth: 336, bubbleWidth: 100, bubbleHeight: 36, gap: 8 });
  it('starts with its text on the field\'s text', () => {
    expect(start).toEqual({ left: 108, top: 10 });
  });
  it('ends against the right margin, just over the bar', () => {
    expect(end).toEqual({ left: 236, top: -44 });
  });
  it('is at each end at 0 and 1, and reaches its column before its height', () => {
    expect(flightAt(start, end, { shift: 0, climb: 0 }, 0)).toEqual(start);
    expect(flightAt(start, end, { shift: 1, climb: 1 }, 0)).toEqual(end);
    expect(MOTION_MS.sendShift).toBeLessThan(MOTION_MS.sendFlight);
  });
  it('a bar that shrinks on the way moves neither the start on screen nor the end over the bar', () => {
    expect(flightAt(start, end, { shift: 0, climb: 0 }, -40).top).toBe(start.top - 40);
    expect(flightAt(start, end, { shift: 1, climb: 1 }, -40)).toEqual(end);
  });
});

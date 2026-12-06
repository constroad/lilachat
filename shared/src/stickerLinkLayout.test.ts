import { describe, expect, it } from 'vitest';
import type { StickerLinkJobView } from './stickerLinks.js';
import { absoluteTenths, formatVideoLength, linkCardLine, preparingSteps, cropXAfterDrag, filmstripTimes, fullBarRatio, pictureRect, squareOnScreen, trimAtBarTap, trimOnStrip, zoomMarks } from './stickerLinkLayout.js';

/** José 06/12, design sl-07: «Recortar». */
describe('pictureRect / squareOnScreen', () => {
  it('a 16:9 video in a 390×219 box fills it; the square is its height, centered', () => {
    // Act
    const picture = pictureRect({ width: 390, height: 219.375 }, { width: 640, height: 360 });
    // Assert
    expect(picture).toEqual({ left: 0, top: 0, width: 390, height: 219.375 });
    expect(squareOnScreen(picture, 0.5)).toEqual({ left: 85.3125, top: 0, width: 219.375, height: 219.375 });
  });

  it('the square never leaves the picture', () => {
    const picture = pictureRect({ width: 390, height: 219.375 }, { width: 640, height: 360 });
    expect(squareOnScreen(picture, 0).left).toBe(0);
    expect(squareOnScreen(picture, 1).left).toBeCloseTo(390 - 219.375);
  });

  it('a tall video (TikTok) sits in the middle; its square is centered up and down', () => {
    const picture = pictureRect({ width: 390, height: 300 }, { width: 360, height: 640 });
    expect(picture.width).toBeCloseTo(168.75);
    expect(picture.left).toBeCloseTo(110.625);
    const square = squareOnScreen(picture, 0.5);
    expect(square.width).toBeCloseTo(168.75);
    expect(square.top).toBeCloseTo((300 - 168.75) / 2);
  });

  it('an empty box or video draws nothing', () => {
    expect(pictureRect({ width: 0, height: 100 }, { width: 640, height: 360 }).width).toBe(0);
  });
});

describe('cropXAfterDrag', () => {
  const picture = { left: 0, top: 0, width: 400, height: 225 };
  it('follows the finger and stops at the edges', () => {
    expect(cropXAfterDrag(0.5, 40, picture)).toBeCloseTo(0.6);
    expect(cropXAfterDrag(0.5, 1_000, picture)).toBeCloseTo(1 - 225 / 2 / 400);
    expect(cropXAfterDrag(0.5, -1_000, picture)).toBeCloseTo(225 / 2 / 400);
  });
});

describe('full-video bar', () => {
  const whole = { offsetMs: 0, totalMs: 167_000, durationMs: 167_000 };
  it('the dot is where the trim starts in the whole video', () => {
    expect(fullBarRatio({ startMs: 12_400, endMs: 16_900 }, whole)).toBeCloseTo(12_400 / 167_000);
    expect(fullBarRatio({ startMs: 0, endMs: 6_000 }, { offsetMs: 750_000, totalMs: 3_600_000 })).toBeCloseTo(750 / 3600);
  });

  it('a tap moves the trim there, its length kept, inside what was fetched', () => {
    expect(trimAtBarTap(0.5, { startMs: 0, endMs: 4_500 }, whole)).toEqual({ startMs: 83_500, endMs: 88_000 });
    expect(trimAtBarTap(1, { startMs: 0, endMs: 4_500 }, whole)).toEqual({ startMs: 162_500, endMs: 167_000 });
    expect(trimAtBarTap(0, { startMs: 1_000, endMs: 4_000 }, { offsetMs: 750_000, totalMs: 3_600_000, durationMs: 60_000 })).toEqual({ startMs: 0, endMs: 3_000 });
  });
});

describe('filmstrip', () => {
  it('five marks from 0:08 to 0:24 (design sl-07)', () => {
    expect(zoomMarks({ startMs: 8_000, endMs: 24_000 }, 0)).toEqual(['0:08', '0:12', '0:16', '0:20', '0:24']);
    expect(zoomMarks({ startMs: 0, endMs: 20_000 }, 750_000)[0]).toBe('12:30');
  });

  it('ten pictures, each the middle of its part', () => {
    expect(filmstripTimes({ startMs: 0, endMs: 20_000 }, 10)).toEqual([1_000, 3_000, 5_000, 7_000, 9_000, 11_000, 13_000, 15_000, 17_000, 19_000]);
  });

  it('the trim over the strip, clipped to it', () => {
    expect(trimOnStrip({ startMs: 12_000, endMs: 16_000 }, { startMs: 8_000, endMs: 24_000 }, 320)).toEqual({ left: 80, width: 80 });
    expect(trimOnStrip({ startMs: 4_000, endMs: 10_000 }, { startMs: 8_000, endMs: 24_000 }, 320)).toEqual({ left: 0, width: 40 });
  });

  it('INICIO and FIN in the whole video\'s time', () => {
    expect(absoluteTenths(12_400, 0)).toBe('0:12,4');
    expect(absoluteTenths(400, 750_000)).toBe('12:30,4');
  });
});

describe('formatVideoLength', () => {
  it('minutes, and hours when there are', () => {
    expect(formatVideoLength(167_000)).toBe('2:47');
    expect(formatVideoLength(3_725_000)).toBe('1:02:05');
    expect(formatVideoLength(0)).toBe('0:00');
  });
});

const job = (over: Partial<StickerLinkJobView> = {}): StickerLinkJobView => ({ id: 'a1b2c3d4e5f6a1b2c3d4e5f6', stage: 'probing', percent: 0, site: 'youtube', title: null, author: null, thumbnail: null, totalMs: null, error: null, preview: null, ...over });

describe('preparingSteps', () => {
  it('before the server answers: reading is the step running', () => {
    expect(preparingSteps(null).map((step) => step.status)).toEqual(['active', 'pending', 'pending']);
  });

  it('fetching: reading done, the preview with its % (design sl-04)', () => {
    const steps = preparingSteps(job({ stage: 'fetching', percent: 62 }));
    expect(steps.map((step) => step.status)).toEqual(['done', 'active', 'pending']);
    expect(steps[1]).toMatchObject({ label: 'Traer una vista previa liviana', percent: 62 });
  });

  it('the filmstrip, then all done', () => {
    expect(preparingSteps(job({ stage: 'thumbs', percent: 100 })).map((step) => step.status)).toEqual(['done', 'done', 'active']);
    expect(preparingSteps(job({ stage: 'ready', percent: 100 })).map((step) => step.status)).toEqual(['done', 'done', 'done']);
  });
});

describe('linkCardLine', () => {
  it('«Obras Lima · 2:47»; without the author, the site', () => {
    expect(linkCardLine(job({ author: 'Obras Lima', totalMs: 167_000 }), 'YouTube')).toBe('Obras Lima · 2:47');
    expect(linkCardLine(job(), 'YouTube')).toBe('YouTube');
    expect(linkCardLine(null, 'TikTok')).toBe('TikTok');
  });
});

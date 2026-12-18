import { describe, expect, it } from 'vitest';
import { addStroke, blankMarkup, canEditPhoto, editedFileName, extendLine, isUntouchedMarkup, markupPlan, onScreen, PEN_COLORS, PEN_SIZES, markupPointOf, undoLastStroke, WHOLE_PHOTO, withCrop } from './photoMarkup.js';

/** Drawing on a photo before sending it (José 17/12: «dibujar trazos tanto en el apk como en el pwa»). */
const shown = { x: 20, y: 100, width: 200, height: 150 };
const red = PEN_COLORS[0];
const medium = PEN_SIZES[1].width;

describe('a finger on the photo', () => {
  it('becomes a fraction of the photo, whatever its size on screen', () => {
    expect(markupPointOf(120, 175, shown)).toEqual({ x: 0.5, y: 0.5 });
    expect(markupPointOf(20, 100, shown)).toEqual({ x: 0, y: 0 });
  });
  it('outside the photo stays on its edge', () => {
    expect(markupPointOf(0, 400, shown)).toEqual({ x: 0, y: 1 });
  });
  it('comes back to the same spot on screen', () => {
    expect(onScreen({ x: 0.5, y: 0, width: 0.5, height: 1 }, shown)).toEqual({ x: 120, y: 100, width: 100, height: 150 });
  });
});

describe('a line', () => {
  it('keeps only points that moved: a still finger is not thousands of points', () => {
    const start = [{ x: 0.1, y: 0.1 }];
    expect(extendLine(start, { x: 0.1001, y: 0.1 })).toBe(start);
    expect(extendLine(start, { x: 0.2, y: 0.1 })).toHaveLength(2);
  });
  it('a tap leaves a dot', () => {
    const markup = addStroke(blankMarkup(), { color: red, width: medium, points: [{ x: 0.3, y: 0.3 }] });
    expect(markup.strokes[0]!.points).toEqual([{ x: 0.3, y: 0.3 }, { x: 0.3, y: 0.3 }]);
  });
  it('with no points draws nothing', () => {
    const before = blankMarkup();
    expect(addStroke(before, { color: red, width: medium, points: [] })).toBe(before);
  });
  it('undo takes the last line away, and with none it does nothing', () => {
    const one = addStroke(blankMarkup(), { color: red, width: medium, points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] });
    const two = addStroke(one, { color: PEN_COLORS[1], width: medium, points: [{ x: 0, y: 1 }, { x: 1, y: 0 }] });
    expect(undoLastStroke(two).strokes).toEqual(one.strokes);
    const blank = blankMarkup();
    expect(undoLastStroke(blank)).toBe(blank);
  });
  it('offers three to five colors and three widths', () => {
    expect(PEN_COLORS.length).toBeGreaterThanOrEqual(3);
    expect(PEN_COLORS.length).toBeLessThanOrEqual(5);
    expect(PEN_SIZES.map((size) => size.label)).toEqual(['Fino', 'Medio', 'Grueso']);
  });
});

describe('the photo that is sent', () => {
  const size = { width: 4000, height: 3000 };
  it('is the real photo: lines scale to its pixels, not to the screen', () => {
    const markup = addStroke(blankMarkup(), { color: red, width: 0.01, points: [{ x: 0.25, y: 0.5 }, { x: 0.75, y: 0.5 }] });
    const plan = markupPlan(size, markup);
    expect(plan.source).toEqual({ originX: 0, originY: 0, width: 4000, height: 3000 });
    expect(plan.strokes[0]).toEqual({ color: red, width: 30, points: [{ x: 1000, y: 1500 }, { x: 3000, y: 1500 }] });
  });
  it('cut, the lines move with the cut', () => {
    const markup = withCrop(addStroke(blankMarkup(), { color: red, width: 0.01, points: [{ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.5 }] }), { x: 0.25, y: 0.25, width: 0.5, height: 0.5 });
    const plan = markupPlan(size, markup);
    expect(plan.source).toEqual({ originX: 1000, originY: 750, width: 2000, height: 1500 });
    expect(plan.strokes[0]!.points).toEqual([{ x: 1000, y: 750 }, { x: 1400, y: 750 }]);
  });
  it('a hair-thin line on a small photo is still one pixel wide', () => {
    const markup = addStroke(blankMarkup(), { color: red, width: 0.0001, points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] });
    expect(markupPlan({ width: 100, height: 80 }, markup).strokes[0]!.width).toBe(1);
  });
  it('untouched, the original goes as it is', () => {
    expect(isUntouchedMarkup(blankMarkup())).toBe(true);
    expect(isUntouchedMarkup(withCrop(blankMarkup(), { ...WHOLE_PHOTO, width: 0.9 }))).toBe(false);
    expect(isUntouchedMarkup(addStroke(blankMarkup(), { color: red, width: medium, points: [{ x: 0, y: 0 }] }))).toBe(false);
  });
  it('is named after the original', () => {
    expect(editedFileName('IMG_20261217.HEIC', false)).toBe('IMG_20261217-editada.jpg');
    expect(editedFileName(undefined, true)).toBe('foto-editada.png');
  });
});

describe('what can be edited', () => {
  it('a photo, not a GIF, a video nor a document', () => {
    expect(['image/jpeg', 'image/png', 'image/webp'].every(canEditPhoto)).toBe(true);
    expect(['image/gif', 'video/mp4', 'application/pdf', '', undefined].some(canEditPhoto)).toBe(false);
  });
});

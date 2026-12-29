import { describe, expect, it } from 'vitest';
import { cssTransformBetween, fitView, panBy, pinchView, planPointAt, viewBetween, withAspect, zoomAt, zoomLimitsOf, zoomPercent, type PlanView } from './planCamera.js';
import { planInk } from './planColors.js';
import { buildHitGrid, buildSnapGrid, pickHit, snapPoint } from './planHits.js';
import type { PlanBox, PlanHit } from './planModel.js';
import { allLayersShown, drawingPointOf, initialLayers, layersTitle, planCoordinatesLabel, planMeasureOf, smallestShownClass, textSizeClass, toggledLayer } from './planMeasure.js';

/** José 29/12, prototype `visor-cad`: the camera, what a tap picks, where a measure snaps, colors and measures. */
const PHONE = { width: 400, height: 800 };
const PLAN: PlanBox = [0, 0, 1000, 500];
const near = (view: PlanView, expected: PlanView) => (['x', 'y', 'w', 'h'] as const).forEach((key) => expect(view[key]).toBeCloseTo(expected[key], 6));

describe('plan camera', () => {
  it('fits the plan centered with a margin, at the screen\'s aspect', () => {
    // Act
    const view = fitView(PLAN, PHONE);
    // Assert
    near(view, { x: -30, y: -810, w: 1060, h: 2120 });
  });

  it('zooms around the finger: the plan point under it stays under it', () => {
    // Arrange
    const view = fitView(PLAN, PHONE);
    const before = planPointAt(view, PHONE, 100, 300);
    // Act
    const zoomed = zoomAt(view, PHONE, 100, 300, 0.5, zoomLimitsOf(view));
    // Assert
    expect(planPointAt(zoomed, PHONE, 100, 300)).toEqual(before);
    expect(zoomed.w).toBeCloseTo(530);
    expect(zoomPercent(view, zoomed)).toBe(200);
  });

  it('never past the limits, in or out', () => {
    // Arrange
    const view = fitView(PLAN, PHONE);
    const limits = zoomLimitsOf(view);
    // Act
    const tooClose = zoomAt(view, PHONE, 0, 0, 1e-9, limits);
    const tooFar = zoomAt(view, PHONE, 0, 0, 1e9, limits);
    // Assert
    expect(tooClose.w).toBeCloseTo(limits.minWidth);
    expect(tooFar.w).toBeCloseTo(limits.maxWidth);
  });

  it('a drag moves the plan with the finger; a pinch zooms and follows the fingers\' middle', () => {
    // Arrange
    const view = fitView(PLAN, PHONE);
    // Act
    const moved = panBy(view, PHONE, 40, -20);
    const pinched = pinchView({ view, mid: [200, 400], distance: 100 }, PHONE, [210, 400], 200, zoomLimitsOf(view));
    // Assert
    expect(moved.x).toBeCloseTo(view.x - 40 * (view.w / 400));
    expect(moved.y).toBeCloseTo(view.y + 20 * (view.w / 400));
    expect(pinched.w).toBeCloseTo(view.w / 2);
    expect(planPointAt(pinched, PHONE, 210, 400)[0]).toBeCloseTo(planPointAt(view, PHONE, 200, 400)[0]);
  });

  it('the CSS transform shows the target view with what was drawn for another', () => {
    // Arrange
    const drawn = fitView(PLAN, PHONE);
    const target = zoomAt(drawn, PHONE, 120, 340, 0.5, zoomLimitsOf(drawn));
    const { scale, x, y } = cssTransformBetween(drawn, target, PHONE);
    // Act: where a plan point lands through the transform, and where the target view puts it.
    const point = [300, 200] as const;
    const drawnScreen = [((point[0] - drawn.x) * PHONE.width) / drawn.w, ((point[1] - drawn.y) * PHONE.width) / drawn.w];
    // Assert
    expect(x + scale * drawnScreen[0]!).toBeCloseTo(((point[0] - target.x) * PHONE.width) / target.w);
    expect(y + scale * drawnScreen[1]!).toBeCloseTo(((point[1] - target.y) * PHONE.width) / target.w);
  });

  it('the animation starts where it is, lands on the target, and a rotation keeps the width', () => {
    // Arrange
    const from = fitView(PLAN, PHONE);
    const to = zoomAt(from, PHONE, 200, 400, 0.25, zoomLimitsOf(from));
    // Act / Assert
    near(viewBetween(from, to, 0), from);
    near(viewBetween(from, to, 1), to);
    expect(viewBetween(from, to, 0.5).w).toBeLessThan(from.w);
    expect(withAspect(from, { width: 800, height: 400 })).toEqual({ ...from, h: from.w / 2 });
  });
});

describe('pickHit', () => {
  const hits: PlanHit[] = [
    { k: 'polyline', l: 0, b: [0, 0, 1000, 500], p: {} },
    { k: 'circle', l: 1, b: [100, 100, 200, 200], p: {} },
    { k: 'line', l: 0, b: [0, 0, 400, 400], p: {}, s: [0, 0, 400, 400] },
    { k: 'insert', l: 2, b: [600, 100, 700, 200], p: {} },
  ];
  const grid = buildHitGrid(hits, PLAN);
  const all = () => true;
  const fitArea = 1000 * 500;

  it('the smallest element under the finger wins', () => {
    // Act / Assert
    expect(pickHit(hits, grid, [150, 150], 5, all, fitArea)).toBe(2);
    expect(pickHit(hits, grid, [160, 120], 5, all, fitArea)).toBe(1);
    expect(pickHit(hits, grid, [650, 150], 5, all, fitArea)).toBe(3);
  });

  it('a line is picked by its stroke, not its box', () => {
    // Act / Assert
    expect(pickHit(hits, grid, [300, 303], 5, all, fitArea)).toBe(2);
    expect(pickHit(hits, grid, [300, 360], 5, all, fitArea)).toBeNull();
  });

  it('a frame as big as the plan only near its edges; nothing on a hidden layer', () => {
    // Act / Assert
    expect(pickHit(hits, grid, [500, 3], 5, all, fitArea)).toBe(0);
    expect(pickHit(hits, grid, [900, 400], 5, all, fitArea)).toBeNull();
    expect(pickHit(hits, grid, [650, 150], 5, (layer) => layer !== 2, fitArea)).toBeNull();
  });
});

describe('snapPoint', () => {
  const snaps = [0, 0, 100, 100, 104, 98, 900, 450];
  const grid = buildSnapGrid(snaps, PLAN);

  it('snaps to the nearest vertex within the radius, or keeps the point', () => {
    // Act / Assert
    expect(snapPoint(snaps, grid, [103, 99], 10)).toEqual({ point: [104, 98], snapped: true });
    expect(snapPoint(snaps, grid, [500, 250], 10)).toEqual({ point: [500, 250], snapped: false });
    expect(snapPoint([], buildSnapGrid([], PLAN), [1, 1], 10).snapped).toBe(false);
  });
});

describe('planInk', () => {
  const INK = '#111113';

  it('on the dark background CAD colors stay, except those too dark to see', () => {
    // Act / Assert
    expect(planInk('#ffff00', 'dark', INK)).toBe('#ffff00');
    expect(planInk('#ffffff', 'dark', INK)).toBe('#ffffff');
    expect(planInk('#0000ff', 'dark', INK)).not.toBe('#0000ff');
  });

  it('on paper white is the ink and light colors darken; dark ones stay', () => {
    // Act / Assert
    expect(planInk('#ffffff', 'light', INK)).toBe(INK);
    expect(planInk('#ffff00', 'light', INK)).toBe('#828200');
    expect(planInk('#ff0000', 'light', INK)).toBe('#ff0000');
    expect(planInk('#00ff00', 'light', INK)).toBe('#00c300');
    expect(planInk('not a color', 'light', INK)).toBe(INK);
  });
});

describe('measures, coordinates, layers and texts', () => {
  const model = { scale: 100, units: 6, origin: [266000, 8720000] as [number, number] };

  it('a measure gives the distance, ΔX and ΔY in the file\'s units', () => {
    // Act
    const measure = planMeasureOf([0, 0], [300, 400], model);
    // Assert
    expect(measure).toEqual({ distance: '5.00 m', deltas: 'ΔX 3.00 m · ΔY 4.00 m' });
  });

  it('the coordinates are the file\'s own, y up', () => {
    // Act / Assert
    expect(drawingPointOf([150, 200], model)).toEqual([266001.5, 8719998]);
    expect(planCoordinatesLabel([150, 200], model)).toBe('X 266\u2009001.50 · Y 8\u2009719\u2009998.00 m');
    expect(planCoordinatesLabel([150, 200], { ...model, units: 0 })).toBe('X 266\u2009001.50 · Y 8\u2009719\u2009998.00');
  });

  it('layers start as the file has them, toggle one by one and all come back', () => {
    // Arrange
    const shown = initialLayers({ layers: [{ name: 'A', color: '#ffffff', count: 1, on: true }, { name: 'B', color: '#ffffff', count: 1, on: false }] });
    // Act
    const toggled = toggledLayer(shown, 0);
    // Assert
    expect(shown).toEqual([true, false]);
    expect(toggled).toEqual([false, false]);
    expect(layersTitle(toggled)).toBe('Capas · 0 de 2');
    expect(allLayersShown(toggled)).toEqual([true, true]);
  });

  it('a text too small to read at this zoom is in a class not drawn', () => {
    // Act
    const shownFrom = smallestShownClass(0.01);
    // Assert: 3 px at 0.01 px per unit needs 300 units.
    expect(textSizeClass(400)).toBeGreaterThanOrEqual(shownFrom);
    expect(textSizeClass(50)).toBeLessThan(shownFrom);
  });
});

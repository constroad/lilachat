import type { PlanPoint } from './planCamera.js';
import type { PlanModel } from './planModel.js';
import { formatPlanLength, formatPlanNumber, planCoordinateValue, planUnitSymbol } from './planUnits.js';

/**
 * «Medir» and the rest of what the viewer writes about places on the plan (José 29/12): two points snapped to
 * vertices give the distance, ΔX and ΔY in the file's units; the coordinates under the mouse are the file's own.
 * The layers' switches and which texts are big enough to draw live here too. PURE.
 */
export type PlanMeasure = { distance: string; deltas: string };
type Units = Pick<PlanModel, 'scale' | 'units'>;

/** The distance between two plan points, in drawing units. */
export const drawingDistance = (a: PlanPoint, b: PlanPoint, model: Pick<PlanModel, 'scale'>): number => Math.hypot(b[0] - a[0], b[1] - a[1]) / model.scale;

/** What the result card says for a measure from `a` to `b`. */
export function planMeasureOf(a: PlanPoint, b: PlanPoint, model: Units): PlanMeasure {
  const dx = Math.abs(b[0] - a[0]) / model.scale;
  const dy = Math.abs(b[1] - a[1]) / model.scale;
  return {
    distance: formatPlanLength(drawingDistance(a, b, model), model.units),
    deltas: `ΔX ${formatPlanLength(dx, model.units)} · ΔY ${formatPlanLength(dy, model.units)}`,
  };
}

/** The plan point as the file's own coordinates (y up again). */
export function drawingPointOf(point: PlanPoint, model: Pick<PlanModel, 'scale' | 'origin'>): PlanPoint {
  return [model.origin[0] + point[0] / model.scale, model.origin[1] - point[1] / model.scale];
}

/** «X 266 012.35 · Y 8 720 101.20 m», for the mouse on a computer. */
export function planCoordinatesLabel(point: PlanPoint, model: Pick<PlanModel, 'scale' | 'origin' | 'units'>): string {
  const [x, y] = drawingPointOf(point, model);
  const symbol = planUnitSymbol(model.units);
  const values = `X ${formatPlanNumber(planCoordinateValue(x, model.units))} · Y ${formatPlanNumber(planCoordinateValue(y, model.units))}`;
  return symbol ? `${values} ${symbol}` : values;
}

/** Each layer shown or not, as the file has them. */
export const initialLayers = (model: Pick<PlanModel, 'layers'>): boolean[] => model.layers.map((layer) => layer.on);

export const toggledLayer = (shown: readonly boolean[], index: number): boolean[] => shown.map((on, at) => (at === index ? !on : on));

export const allLayersShown = (shown: readonly boolean[]): boolean[] => shown.map(() => true);

/** «Capas · 3 de 8». */
export const layersTitle = (shown: readonly boolean[]): string => `Capas · ${shown.filter(Boolean).length} de ${shown.length}`;

/** A text smaller than this on screen is not drawn: nobody reads it, and it costs the most to draw. */
export const MIN_TEXT_PIXELS = 3;

/** The size class of a text by its height in plan units: one class per doubling. */
export const textSizeClass = (height: number): number => Math.floor(Math.log2(Math.max(1, height)));

/** The smallest size class drawn at `pixelsPerUnit` (texts in that class are at least about `MIN_TEXT_PIXELS` / 2 tall). */
export const smallestShownClass = (pixelsPerUnit: number): number => textSizeClass(MIN_TEXT_PIXELS / Math.max(1e-9, pixelsPerUnit)) - 1;

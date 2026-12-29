import type { PlanBox } from './planModel.js';

/**
 * The plan viewer's camera (José 29/12, prototype `visor-cad`): an SVG viewBox in plan integers that follows the
 * screen's aspect, so a screen point maps exactly. While a finger moves, the drawn plan is only moved and scaled
 * (`cssTransformBetween`): the browser does not draw it again until the gesture ends. PURE.
 */
export type PlanView = { x: number; y: number; w: number; h: number };
export type ScreenSize = { width: number; height: number };
export type PlanPoint = [x: number, y: number];
export type ZoomLimits = { minWidth: number; maxWidth: number };

/** The margin around the plan when it is fitted. */
export const FIT_PADDING = 1.06;
/** How far out the camera goes, past the fitted plan. */
export const MAX_ZOOM_OUT = 2.2;
/** How far in: the fitted plan's width over this. */
export const MAX_ZOOM_IN = 4000;
/** A double tap zooms in to this share of the width. */
export const DOUBLE_TAP_ZOOM = 0.45;
/** The opening starts this much closer and eases out to the fitted plan. */
export const OPENING_ZOOM = 0.82;

const aspectOf = (size: ScreenSize) => (size.width > 0 ? Math.max(1, size.height) / size.width : 1);

export const boxWidth = (box: PlanBox) => Math.max(1, box[2] - box[0]);
export const boxHeight = (box: PlanBox) => Math.max(1, box[3] - box[1]);

/** The whole `box` centered with a margin, at the screen's aspect. */
export function fitView(box: PlanBox, size: ScreenSize, padding = FIT_PADDING): PlanView {
  const aspect = aspectOf(size);
  const w = Math.max(boxWidth(box), boxHeight(box) / aspect) * padding;
  const h = w * aspect;
  return { x: (box[0] + box[2]) / 2 - w / 2, y: (box[1] + box[3]) / 2 - h / 2, w, h };
}

export const zoomLimitsOf = (fitted: PlanView): ZoomLimits => ({ minWidth: fitted.w / MAX_ZOOM_IN, maxWidth: fitted.w * MAX_ZOOM_OUT });

/** The same view at the screen's aspect (after a rotation or a resize). */
export const withAspect = (view: PlanView, size: ScreenSize): PlanView => ({ ...view, h: view.w * aspectOf(size) });

/** The plan point under a screen point. */
export function planPointAt(view: PlanView, size: ScreenSize, sx: number, sy: number): PlanPoint {
  const perPixel = view.w / Math.max(1, size.width);
  return [view.x + sx * perPixel, view.y + sy * perPixel];
}

/** Plan units per screen pixel. */
export const unitsPerPixel = (view: PlanView, size: ScreenSize): number => view.w / Math.max(1, size.width);

/** Zoomed by `factor` (under 1 is closer) keeping the plan point under (sx, sy) where it is. */
export function zoomAt(view: PlanView, size: ScreenSize, sx: number, sy: number, factor: number, limits: ZoomLimits): PlanView {
  const w = Math.min(limits.maxWidth, Math.max(limits.minWidth, view.w * factor));
  const [px, py] = planPointAt(view, size, sx, sy);
  const perPixel = w / Math.max(1, size.width);
  return { x: px - sx * perPixel, y: py - sy * perPixel, w, h: w * aspectOf(size) };
}

/** Moved with the finger: (dx, dy) screen pixels. */
export function panBy(view: PlanView, size: ScreenSize, dx: number, dy: number): PlanView {
  const perPixel = unitsPerPixel(view, size);
  return { ...view, x: view.x - dx * perPixel, y: view.y - dy * perPixel };
}

export type PinchStart = { view: PlanView; mid: PlanPoint; distance: number };

/** Two fingers: zoomed around where they started, and moved with their middle. */
export function pinchView(start: PinchStart, size: ScreenSize, mid: PlanPoint, distance: number, limits: ZoomLimits): PlanView {
  const zoomed = zoomAt(start.view, size, start.mid[0], start.mid[1], start.distance / Math.max(1, distance), limits);
  return panBy(zoomed, size, mid[0] - start.mid[0], mid[1] - start.mid[1]);
}

/** The zoom chip: 100 % is the fitted plan. */
export const zoomPercent = (fitted: PlanView, view: PlanView): number => Math.round((fitted.w / view.w) * 100);

/**
 * The CSS transform (origin at the top left, in px) that shows `to` with what was drawn for `from`, so the browser
 * moves a bitmap instead of drawing the plan again on each frame.
 */
export function cssTransformBetween(from: PlanView, to: PlanView, size: ScreenSize): { scale: number; x: number; y: number } {
  const pixelsPerUnit = Math.max(1, size.width) / to.w;
  return { scale: from.w / to.w, x: (from.x - to.x) * pixelsPerUnit, y: (from.y - to.y) * pixelsPerUnit };
}

/** «Llega» (chat-motion): fast at first, soft at the end. */
export const easeOutCubic = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** The view on the way, at `t` from 0 to 1 (the width eases in log space, so a big zoom does not rush). */
export function viewBetween(from: PlanView, to: PlanView, t: number): PlanView {
  const k = easeOutCubic(t);
  const w = Math.exp(Math.log(from.w) + (Math.log(to.w) - Math.log(from.w)) * k);
  const share = from.w === to.w ? k : (from.w - w) / (from.w - to.w);
  const ratio = w / from.w;
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, w, h: from.h * ratio };
}

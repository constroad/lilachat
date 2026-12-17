/**
 * The numbers of a photo under the fingers (José 17/12: «abro una imagen y no puedo pellizcar con 2 dedos para
 * hacer zoom»), the same as the app's (`app/src/chat/visor.ts`). Points are measured from the middle of the
 * screen where the photo is. PURE: `TouchStage` reads the fingers and draws.
 */
export type Point = { x: number; y: number };
export type View = { zoom: number; x: number; y: number };
export type Size = { width: number; height: number };

export const WHOLE: View = { zoom: 1, x: 0, y: 0 };
const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;
/** Under this it counts as not zoomed: a pinch never comes back to exactly 1. */
const NOT_ZOOMED = 1.1;
/** A drag starts after this much (px); less is a tap. */
export const DRAG_START = 14;
export const TAP_MAX = 10;
/** Two taps this close (ms, px) are a double tap. */
export const DOUBLE_TAP_MS = 280;
export const DOUBLE_TAP_PX = 40;
const CLOSE_DISTANCE = 140;
const CLOSE_SPEED = 1000;
const NEXT_SPEED = 400;
const NEXT_PART = 0.3;
/** At this distance nothing of the black is left. */
const FADE_DISTANCE = 600;

export const isZoomed = (view: View): boolean => view.zoom > NOT_ZOOMED;

const between = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

/** Zoomed, it moves until its edge touches the screen's; beyond it there is only black. */
export function insideOf(view: View, size: Size): View {
  return { zoom: view.zoom, x: between(view.x, (size.width * (view.zoom - 1)) / 2), y: between(view.y, (size.height * (view.zoom - 1)) / 2) };
}

/** Two fingers: the spot of the photo between them stays between them. */
export function pinched(start: { view: View; middle: Point; distance: number }, now: { middle: Point; distance: number }, size: Size): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, (start.view.zoom * now.distance) / Math.max(1, start.distance)));
  const grown = zoom / start.view.zoom;
  return insideOf({ zoom, x: now.middle.x - (start.middle.x - start.view.x) * grown, y: now.middle.y - (start.middle.y - start.view.y) * grown }, size);
}

/** Two taps go closer to where they landed, or back to the whole photo. */
export function doubleTapped(view: View, at: Point, size: Size): View {
  if (isZoomed(view)) return WHOLE;
  return insideOf({ zoom: DOUBLE_TAP_ZOOM, x: -at.x * (DOUBLE_TAP_ZOOM - 1), y: -at.y * (DOUBLE_TAP_ZOOM - 1) }, size);
}

/** Dragged up or down and let go: far or fast enough closes it. Speeds in px/s. */
export const closesWith = (dy: number, speed: number): boolean => Math.abs(dy) > CLOSE_DISTANCE || Math.abs(speed) > CLOSE_SPEED;

/** Dragged sideways and let go: 1 for the next one, -1 for the one before, 0 to stay. */
export function turnWith(dx: number, speed: number, width: number, has: { before: boolean; after: boolean }): -1 | 0 | 1 {
  const far = Math.abs(dx) > width * NEXT_PART;
  const fast = Math.abs(speed) > NEXT_SPEED && Math.sign(speed) === Math.sign(dx);
  if (!far && !fast) return 0;
  if (dx < 0) return has.after ? 1 : 0;
  return has.before ? -1 : 0;
}

/** With nothing on that side it gives only a third: it says there is no more. */
export const pulled = (dx: number, has: { before: boolean; after: boolean }): number => ((dx < 0 ? has.after : has.before) ? dx : dx / 3);

export const fadeOf = (dy: number): number => Math.max(0, 1 - Math.abs(dy) / FADE_DISTANCE);

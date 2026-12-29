import type { PlanPoint } from '@lilachat/shared';

/**
 * The fingers and the mouse over the plan (José 29/12, prototype `visor-cad`): one finger drags, two pinch, the
 * wheel zooms at the cursor (with Ctrl, a trackpad pinch), a tap selects or places a measure point, and a quick
 * second tap zooms in. Screen points are relative to the element, in CSS pixels.
 */
export type PlanGestureHandlers = {
  start: () => void;
  pan: (dx: number, dy: number) => void;
  pinch: (start: { mid: PlanPoint; distance: number }, mid: PlanPoint, distance: number) => void;
  wheel: (at: PlanPoint, factor: number) => void;
  tap: (at: PlanPoint) => void;
  doubleTap: (at: PlanPoint) => void;
  hover: (at: PlanPoint) => void;
  end: () => void;
};

/** A finger that moved less than this (px) still taps. */
const TAP_SLOP = 6;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_SLOP = 30;
const WHEEL_STEP = 0.0016;
const PINCH_WHEEL_STEP = 0.01;

type Gesture = { kind: 'pan'; start: PlanPoint; moved: boolean } | { kind: 'pinch'; mid: PlanPoint; distance: number };

const midOf = (a: PlanPoint, b: PlanPoint): PlanPoint => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const distanceOf = (a: PlanPoint, b: PlanPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]);

class PlanGestures {
  private readonly pointers = new Map<number, PlanPoint>();
  private gesture: Gesture | null = null;
  private lastTap = { at: 0, point: [0, 0] as PlanPoint };

  constructor(private readonly element: HTMLElement, private readonly handlers: PlanGestureHandlers) {}

  private local(event: PointerEvent | WheelEvent): PlanPoint {
    const box = this.element.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }

  private begin(moved = false): void {
    const points = [...this.pointers.values()];
    if (points.length === 1) this.gesture = { kind: 'pan', start: points[0]!, moved };
    if (points.length === 2) this.gesture = { kind: 'pinch', mid: midOf(points[0]!, points[1]!), distance: distanceOf(points[0]!, points[1]!) };
    this.handlers.start();
  }

  /** The cards and tools float inside the canvas (their icons are SVG too): a press on them is theirs. The plan never takes the pointer. */
  private onPlan(event: Event): boolean {
    return event.target === this.element;
  }

  readonly down = (event: PointerEvent): void => {
    if (!this.onPlan(event)) return;
    try {
      this.element.setPointerCapture(event.pointerId);
    } catch {
      // A synthetic pointer (a test, a script) has nothing to capture.
    }
    this.pointers.set(event.pointerId, this.local(event));
    if (this.gesture) this.handlers.end();
    this.begin();
  };

  readonly move = (event: PointerEvent): void => {
    const point = this.local(event);
    if (event.pointerType === 'mouse') this.handlers.hover(point);
    const gesture = this.gesture;
    if (!this.pointers.has(event.pointerId) || !gesture) return;
    this.pointers.set(event.pointerId, point);
    const points = [...this.pointers.values()];
    if (gesture.kind === 'pan' && points.length === 1) {
      const [dx, dy] = [point[0] - gesture.start[0], point[1] - gesture.start[1]];
      if (Math.hypot(dx, dy) > TAP_SLOP) gesture.moved = true;
      if (gesture.moved) this.handlers.pan(dx, dy);
    } else if (gesture.kind === 'pinch' && points.length === 2) {
      this.handlers.pinch(gesture, midOf(points[0]!, points[1]!), distanceOf(points[0]!, points[1]!));
    }
  };

  private tapped(point: PlanPoint): void {
    const now = performance.now();
    if (now - this.lastTap.at < DOUBLE_TAP_MS && distanceOf(point, this.lastTap.point) < DOUBLE_TAP_SLOP) {
      this.lastTap = { at: 0, point };
      return this.handlers.doubleTap(point);
    }
    this.lastTap = { at: now, point };
    this.handlers.tap(point);
  }

  readonly up = (event: PointerEvent): void => {
    if (!this.pointers.has(event.pointerId)) return;
    const gesture = this.gesture;
    const wasTap = gesture?.kind === 'pan' && !gesture.moved && this.pointers.size === 1;
    this.pointers.delete(event.pointerId);
    this.handlers.end();
    this.gesture = null;
    // One finger left of a pinch keeps dragging from where it is, and never taps.
    if (this.pointers.size === 1) return this.begin(true);
    if (wasTap && event.type === 'pointerup') this.tapped(this.local(event));
  };

  readonly wheel = (event: WheelEvent): void => {
    if (!this.onPlan(event)) return;
    event.preventDefault();
    this.handlers.wheel(this.local(event), Math.exp(event.deltaY * (event.ctrlKey ? PINCH_WHEEL_STEP : WHEEL_STEP)));
  };
}

/** Listens on `element` until the returned function is called. */
export function attachPlanGestures(element: HTMLElement, handlers: PlanGestureHandlers): () => void {
  const gestures = new PlanGestures(element, handlers);
  element.addEventListener('pointerdown', gestures.down);
  element.addEventListener('pointermove', gestures.move);
  element.addEventListener('pointerup', gestures.up);
  element.addEventListener('pointercancel', gestures.up);
  element.addEventListener('wheel', gestures.wheel, { passive: false });
  return () => {
    element.removeEventListener('pointerdown', gestures.down);
    element.removeEventListener('pointermove', gestures.move);
    element.removeEventListener('pointerup', gestures.up);
    element.removeEventListener('pointercancel', gestures.up);
    element.removeEventListener('wheel', gestures.wheel);
  };
}

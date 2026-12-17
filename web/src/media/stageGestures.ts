import { closesWith, DOUBLE_TAP_MS, DOUBLE_TAP_PX, doubleTapped, DRAG_START, fadeOf, insideOf, isZoomed, pinched, pulled, TAP_MAX, turnWith, WHOLE, type Point, type View } from './photoGestures';

/** What the stage asks of its viewer, read at each move: the photo in sight changes under the same gestures. */
export type StageProps = {
  at: number;
  total: number;
  onMove: (at: number) => void;
  onClose: () => void;
  /** One tap on the photo: the bars go or come back. */
  onTap: () => void;
  /** A video only passes and closes: its own buttons do the rest. */
  zooms: boolean;
};
/** The elements it draws on. `root` is the viewer, whose `--viewer-fade` goes from 1 to 0 as the photo is dragged out. */
export type StageParts = { box: HTMLElement | null; track: HTMLElement | null; photo: HTMLElement | null; root: HTMLElement | null };
/** A finger as the browser reports it (a React or a DOM pointer event). */
type Press = { pointerId: number; pointerType: string; clientX: number; clientY: number; timeStamp: number; type: string; target: EventTarget | null };
type Finger = Point & { at: number };
type Gesture = { kind: 'press' | 'sideways' | 'out' | 'pan' | 'pinch' | 'spent'; from: Point; view: View; distance: number; moved: number };

const SETTLE_MS = 220;
const EASE = 'cubic-bezier(0.22, 0.61, 0.36, 1)';
/** Between one photo and the next (px). */
export const GAP = 16;
/** Speed is read from the last moves only (ms). */
const SPEED_WINDOW_MS = 90;
const CONTROLS = 'button, a, input, [role="slider"]';

const stillness = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const distanceOf = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middleOf = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** The fingers on a photo. It draws straight on the elements: they move 60 times a second and React has nothing to say in between. */
export class StageGestures {
  private view: View = WHOLE;
  private fingers = new Map<number, Finger>();
  private trail: Finger[] = [];
  private gesture: Gesture | null = null;
  private lastTap: Finger | null = null;
  private tapTimer?: ReturnType<typeof setTimeout>;
  private turnTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly props: () => StageProps, private readonly parts: () => StageParts) {}

  /** Another photo in sight starts whole and in its place. */
  reset(): void {
    clearTimeout(this.turnTimer);
    this.turnTimer = undefined;
    this.gesture = null;
    this.show(WHOLE);
    this.slide(0, 0);
  }
  dispose(): void {
    clearTimeout(this.tapTimer);
    clearTimeout(this.turnTimer);
    this.turnTimer = undefined;
  }

  down = (event: Press): void => {
    if (event.pointerType === 'mouse' || this.turnTimer || (event.target as Element).closest(CONTROLS)) return;
    const point = this.pointOf(event);
    this.fingers.set(event.pointerId, point);
    this.trail = [point];
    if (this.fingers.size === 2 && this.props().zooms) {
      this.slide(0, 0);
      this.begin('pinch');
    } else if (this.fingers.size === 1) this.begin(isZoomed(this.view) ? 'pan' : 'press');
  };
  move = (event: Press): void => {
    const now = this.gesture;
    if (!now || !this.fingers.has(event.pointerId)) return;
    const point = this.pointOf(event);
    this.fingers.set(event.pointerId, point);
    if (now.kind === 'pinch') return this.pinch(now);
    this.trail.push(point);
    const dx = point.x - now.from.x;
    const dy = point.y - now.from.y;
    now.moved = Math.max(now.moved, Math.hypot(dx, dy));
    if (now.kind === 'press' && now.moved > DRAG_START) now.kind = Math.abs(dx) > Math.abs(dy) ? 'sideways' : 'out';
    if (now.kind === 'pan') this.show(insideOf({ zoom: now.view.zoom, x: now.view.x + dx, y: now.view.y + dy }, this.size()));
    else if (now.kind === 'sideways') this.slide(pulled(dx, this.sides()), 0);
    else if (now.kind === 'out') this.slide(0, dy);
  };
  up = (event: Press): void => {
    const now = this.gesture;
    if (!this.fingers.delete(event.pointerId) || !now) return;
    if (now.kind === 'pinch') return this.endPinch();
    if (this.fingers.size > 0) return;
    this.gesture = null;
    const point = this.pointOf(event);
    // The browser took the finger (a call, the system's gesture): nothing of it counts.
    const cancelled = event.type === 'pointercancel';
    if (now.kind === 'sideways') this.endSideways(point.x - now.from.x, cancelled);
    else if (now.kind === 'out') this.endOut(point.y - now.from.y, cancelled);
    else if (now.kind !== 'spent' && now.moved <= TAP_MAX && !cancelled) this.tapped(point);
  };

  private pinch(now: Gesture): void {
    const [first, second] = [...this.fingers.values()];
    if (first && second) this.show(pinched({ view: now.view, middle: now.from, distance: now.distance }, { middle: middleOf(first, second), distance: distanceOf(first, second) }, this.size()));
  }
  /** The finger that stays goes on moving the photo, and does not count as a tap. */
  private endPinch(): void {
    const zoomed = isZoomed(this.view);
    if (!zoomed) this.show(WHOLE, true);
    this.begin(zoomed ? 'pan' : 'spent');
    if (this.gesture) this.gesture.moved = TAP_MAX + 1;
  }
  private endSideways(dx: number, cancelled: boolean): void {
    const turn = cancelled ? 0 : turnWith(dx, this.speed().x, this.size().width, this.sides());
    if (!turn) return this.slide(0, 0, true);
    this.slide(-turn * (this.size().width + GAP), 0, true);
    this.turnTimer = setTimeout(() => {
      this.turnTimer = undefined;
      this.props().onMove(this.props().at + turn);
    }, stillness() ? 0 : SETTLE_MS);
  }
  private endOut(dy: number, cancelled: boolean): void {
    if (!cancelled && closesWith(dy, this.speed().y)) this.props().onClose();
    else this.slide(0, 0, true);
  }
  private tapped(point: Finger): void {
    if (!this.props().zooms) return;
    const before = this.lastTap;
    clearTimeout(this.tapTimer);
    if (before && point.at - before.at < DOUBLE_TAP_MS && distanceOf(before, point) < DOUBLE_TAP_PX) {
      this.lastTap = null;
      return this.show(doubleTapped(this.view, point, this.size()), true);
    }
    this.lastTap = point;
    this.tapTimer = setTimeout(() => this.props().onTap(), DOUBLE_TAP_MS);
  }

  private begin(kind: Gesture['kind']): void {
    const [first, second] = [...this.fingers.values()];
    this.gesture = first ? { kind, from: second ? middleOf(first, second) : first, view: this.view, distance: second ? distanceOf(first, second) : 0, moved: 0 } : null;
  }
  private size() {
    const { box } = this.parts();
    return { width: box?.clientWidth || 1, height: box?.clientHeight || 1 };
  }
  private sides() {
    const { at, total } = this.props();
    return { before: at > 0, after: at < total - 1 };
  }
  private pointOf(event: Press): Finger {
    const rect = this.parts().box!.getBoundingClientRect();
    return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2, at: event.timeStamp };
  }
  private speed(): Point {
    const last = this.trail[this.trail.length - 1];
    const first = this.trail.find((one) => last && last.at - one.at <= SPEED_WINDOW_MS);
    const seconds = last && first ? (last.at - first.at) / 1000 : 0;
    return last && first && seconds > 0 ? { x: (last.x - first.x) / seconds, y: (last.y - first.y) / seconds } : { x: 0, y: 0 };
  }

  private show(next: View, settles = false): void {
    this.view = next;
    this.paint(this.parts().photo, next.zoom > 1 ? `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.zoom})` : '', settles);
  }
  private slide(x: number, y: number, settles = false): void {
    this.paint(this.parts().track, x || y || settles ? `translate3d(${x}px, ${y}px, 0)` : '', settles);
    this.parts().root?.style.setProperty('--viewer-fade', String(fadeOf(y)));
  }
  private paint(element: HTMLElement | null, transform: string, settles: boolean): void {
    if (!element) return;
    element.style.transition = settles && !stillness() ? `transform ${SETTLE_MS}ms ${EASE}` : 'none';
    element.style.transform = transform;
  }
}

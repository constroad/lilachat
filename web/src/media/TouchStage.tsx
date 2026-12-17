import { useEffect, useLayoutEffect, useRef, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { closesWith, DOUBLE_TAP_MS, DOUBLE_TAP_PX, doubleTapped, DRAG_START, fadeOf, insideOf, isZoomed, pinched, pulled, TAP_MAX, turnWith, WHOLE, type Point, type View } from './photoGestures';

type Props = {
  at: number;
  total: number;
  onMove: (at: number) => void;
  onClose: () => void;
  /** One tap on the photo: the bars go or come back. */
  onTap: () => void;
  /** A video only passes and closes: its own buttons do the rest. */
  zooms: boolean;
  /** The viewer, whose `--viewer-fade` goes from 1 to 0 as the photo is dragged out. */
  root: RefObject<HTMLElement>;
  /** What a neighbour looks like while it comes in. */
  preview: (at: number) => ReactNode;
  children: ReactNode;
};
type Finger = Point & { at: number };
type Gesture = { kind: 'press' | 'sideways' | 'out' | 'pan' | 'pinch' | 'spent'; from: Point; view: View; distance: number; moved: number };

const SETTLE_MS = 220;
const EASE = 'cubic-bezier(0.22, 0.61, 0.36, 1)';
/** Between one photo and the next (px). */
const GAP = 16;
/** Speed is read from the last moves only (ms). */
const SPEED_WINDOW_MS = 90;
const CONTROLS = 'button, a, input, [role="slider"]';

const stillness = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const distanceOf = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middleOf = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Draws straight on the elements: a finger moves 60 times a second and React has nothing to say in between. */
function useStage(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLDivElement>(null);
  const view = useRef<View>(WHOLE);
  const fingers = useRef(new Map<number, Finger>());
  const trail = useRef<Finger[]>([]);
  const gesture = useRef<Gesture | null>(null);
  const lastTap = useRef<Finger | null>(null);
  const timers = useRef<{ tap?: ReturnType<typeof setTimeout>; turn?: ReturnType<typeof setTimeout> }>({});
  const latest = useRef(props);
  latest.current = props;

  const size = () => ({ width: box.current?.clientWidth || 1, height: box.current?.clientHeight || 1 });
  const paint = (element: HTMLElement | null, transform: string, settles: boolean) => {
    if (!element) return;
    element.style.transition = settles && !stillness() ? `transform ${SETTLE_MS}ms ${EASE}` : 'none';
    element.style.transform = transform;
  };
  const show = (next: View, settles = false) => {
    view.current = next;
    paint(photo.current, isZoomed(next) || next.zoom > 1 ? `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.zoom})` : '', settles);
  };
  const slide = (x: number, y: number, settles = false) => {
    paint(track.current, x || y || settles ? `translate3d(${x}px, ${y}px, 0)` : '', settles);
    latest.current.root.current?.style.setProperty('--viewer-fade', String(fadeOf(y)));
  };

  // Another photo in sight starts whole and in its place, before it is painted.
  useLayoutEffect(() => {
    clearTimeout(timers.current.turn);
    gesture.current = null;
    show(WHOLE);
    slide(0, 0);
  }, [props.at]);
  useEffect(() => {
    const running = timers.current;
    return () => {
      clearTimeout(running.tap);
      clearTimeout(running.turn);
    };
  }, []);

  const pointOf = (event: PointerEvent): Finger => {
    const rect = box.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2, at: event.timeStamp };
  };
  const begin = (kind: Gesture['kind']) => {
    const [first, second] = [...fingers.current.values()];
    if (!first) return (gesture.current = null);
    return (gesture.current = { kind, from: second ? middleOf(first, second) : first, view: view.current, distance: second ? distanceOf(first, second) : 0, moved: 0 });
  };
  const speed = (): Point => {
    const last = trail.current[trail.current.length - 1];
    const first = trail.current.find((one) => last && last.at - one.at <= SPEED_WINDOW_MS);
    const seconds = last && first ? (last.at - first.at) / 1000 : 0;
    return last && first && seconds > 0 ? { x: (last.x - first.x) / seconds, y: (last.y - first.y) / seconds } : { x: 0, y: 0 };
  };
  const sides = () => ({ before: latest.current.at > 0, after: latest.current.at < latest.current.total - 1 });

  const down = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || timers.current.turn || (event.target as Element).closest(CONTROLS)) return;
    fingers.current.set(event.pointerId, pointOf(event));
    trail.current = [pointOf(event)];
    if (fingers.current.size === 2 && latest.current.zooms) {
      slide(0, 0);
      begin('pinch');
    } else if (fingers.current.size === 1) begin(isZoomed(view.current) ? 'pan' : 'press');
  };
  const move = (event: PointerEvent) => {
    const now = gesture.current;
    if (!now || !fingers.current.has(event.pointerId)) return;
    const point = pointOf(event);
    fingers.current.set(event.pointerId, point);
    if (now.kind === 'pinch') {
      const [first, second] = [...fingers.current.values()];
      if (first && second) show(pinched({ view: now.view, middle: now.from, distance: now.distance }, { middle: middleOf(first, second), distance: distanceOf(first, second) }, size()));
      return;
    }
    trail.current.push(point);
    const dx = point.x - now.from.x;
    const dy = point.y - now.from.y;
    now.moved = Math.max(now.moved, Math.hypot(dx, dy));
    if (now.kind === 'press' && now.moved > DRAG_START) now.kind = Math.abs(dx) > Math.abs(dy) ? 'sideways' : 'out';
    if (now.kind === 'pan') show(insideOf({ zoom: now.view.zoom, x: now.view.x + dx, y: now.view.y + dy }, size()));
    else if (now.kind === 'sideways') slide(pulled(dx, sides()), 0);
    else if (now.kind === 'out') slide(0, dy);
  };
  const turnTo = (turn: -1 | 1) => {
    slide(-turn * (size().width + GAP), 0, true);
    timers.current.turn = setTimeout(() => {
      timers.current.turn = undefined;
      latest.current.onMove(latest.current.at + turn);
    }, stillness() ? 0 : SETTLE_MS);
  };
  const tapped = (point: Finger) => {
    if (!latest.current.zooms) return;
    const before = lastTap.current;
    clearTimeout(timers.current.tap);
    if (before && point.at - before.at < DOUBLE_TAP_MS && distanceOf(before, point) < DOUBLE_TAP_PX) {
      lastTap.current = null;
      return show(doubleTapped(view.current, point, size()), true);
    }
    lastTap.current = point;
    timers.current.tap = setTimeout(() => latest.current.onTap(), DOUBLE_TAP_MS);
  };
  const up = (event: PointerEvent) => {
    const now = gesture.current;
    if (!fingers.current.delete(event.pointerId) || !now) return;
    const cancelled = event.type === 'pointercancel';
    if (now.kind === 'pinch') {
      if (!isZoomed(view.current)) show(WHOLE, true);
      // The finger that stays goes on moving the photo, and does not count as a tap.
      begin(isZoomed(view.current) ? 'pan' : 'spent');
      if (gesture.current) gesture.current.moved = TAP_MAX + 1;
      return;
    }
    if (fingers.current.size > 0) return;
    gesture.current = null;
    const point = pointOf(event);
    const pace = speed();
    const dx = point.x - now.from.x;
    const dy = point.y - now.from.y;
    if (now.kind === 'sideways') {
      const turn = cancelled ? 0 : turnWith(dx, pace.x, size().width, sides());
      if (turn) turnTo(turn);
      else slide(0, 0, true);
    } else if (now.kind === 'out') {
      if (!cancelled && closesWith(dy, pace.y)) latest.current.onClose();
      else slide(0, 0, true);
    } else if (now.kind !== 'spent' && now.moved <= TAP_MAX && !cancelled) tapped(point);
  };
  return { box, track, photo, handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } };
}

/**
 * Where a viewer shows its photo. On a phone it answers as the app's: two fingers or two taps to zoom, one to
 * move around it, sideways for the next one, up or down to leave, and a tap for the bars. A mouse does none of it.
 */
export function TouchStage(props: Props) {
  const { box, track, photo, handlers } = useStage(props);
  const touch = window.matchMedia?.('(pointer: coarse)').matches === true;
  const beside = touch ? [props.at - 1, props.at + 1].filter((at) => at >= 0 && at < props.total) : [];
  return (
    <div ref={box} data-testid="visor-escenario" className="absolute inset-0 touch-none select-none" {...handlers}>
      <div ref={track} className="absolute inset-0">
        {beside.map((at) => (
          <div key={at} aria-hidden className="pointer-events-none absolute inset-y-0 w-full" style={{ left: at < props.at ? `calc(-100% - ${GAP}px)` : `calc(100% + ${GAP}px)` }}>
            {props.preview(at)}
          </div>
        ))}
        <div ref={photo} data-testid="visor-ampliable" className="absolute inset-0">{props.children}</div>
      </div>
    </div>
  );
}

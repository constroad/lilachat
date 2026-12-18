import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cssEasing, LIVE_FILL_MS, MOTION_MS } from '@lilachat/shared';
import { useLiveEntry, useLiveFrom } from './liveCard';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const clamp = (share: number) => Math.min(1, Math.max(0, share));

/** A part's entry (`useLiveEntry`): its key and the delay of its fill, or null when it shows as it is. */
export type LiveEntry = { key: string | null; delay: number | null };
const STILL: LiveEntry = { key: null, delay: null };

/**
 * A fill on appearing waits, drawn empty, until its card is in sight: the list draws rows above and below the screen
 * (`overscan`), and one that filled there would be seen full. Returns how to stop waiting.
 */
function playWhenSeen(element: Element, move: Animation): () => void {
  if (typeof IntersectionObserver !== 'function') return () => undefined;
  move.pause();
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    seen.disconnect();
    move.play();
  });
  seen.observe(element);
  return () => seen.disconnect();
}

/**
 * The element fills from empty the first time its card appears (José 18/12), and when the share changes while on
 * screen it goes from the old look to the new one once (José 17/12), up or down alike; the number beside it is already
 * the real one. Web Animations on the compositor; reduced motion: as it is.
 */
function useLiveMove<T extends Element>(part: string, share: number, entry: LiveEntry, look: (share: number) => Keyframe) {
  const element = useRef<T>(null);
  const from = useLiveFrom(part, share);
  useLayoutEffect(() => {
    if (reducedMotion() || typeof element.current?.animate !== 'function') return undefined;
    if (from !== null) {
      const move = element.current.animate([look(clamp(from)), look(clamp(share))], { duration: LIVE_FILL_MS, easing: cssEasing('standard') });
      return () => move.cancel();
    }
    if (entry.delay === null) return undefined;
    const fill = element.current.animate([look(0), look(clamp(share))], { duration: LIVE_FILL_MS, delay: entry.delay, easing: cssEasing('decelerate'), fill: 'backwards' });
    const stop = playWhenSeen(element.current, fill);
    return () => {
      stop();
      fill.cancel();
    };
    // Only a change of the value or of the card starts it; a render without one never does.
  }, [share, entry.key]);
  return element;
}

/** The «m³ despachados» bar (block `progress`): it grows from zero when its card appears. */
export function LiveBarFill({ share, className }: { share: number; className: string }) {
  const bar = useLiveMove<HTMLDivElement>('bar', share, useLiveEntry('bar'), (value) => ({ width: `${value * 100}%` }));
  return <div ref={bar} data-testid="progreso-relleno" className={`h-full rounded-full ${className}`} style={{ width: `${Math.round(clamp(share) * 100)}%` }} />;
}

/** A tank's liquid (block `tank`): drawn full and scaled from its floor, so the level moves without re-drawing. */
export function LiveTankLiquid({ name, level, width, height, radius, paint, entry = STILL }: { name: string; level: number; width: number; height: number; radius: number; paint: { fill: string } | { className: string }; entry?: LiveEntry }) {
  const liquid = useLiveMove<SVGRectElement>(`tank:${name}`, level, entry, (value) => ({ transform: `scaleY(${value})` }));
  return <rect ref={liquid} data-testid="tanque-liquido" x={1} y={0} width={width - 2} height={height} rx={radius} {...paint} style={{ transform: `scaleY(${clamp(level)})`, transformBox: 'fill-box', transformOrigin: 'bottom' }} />;
}

/** What follows a fill (a tank's «Saludable / Bajo el mínimo»): it fades in once the liquid got to its level. */
export function AfterFill({ entry, children }: { entry: LiveEntry; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (entry.delay === null || reducedMotion() || typeof box.current?.animate !== 'function') return undefined;
    const fade = box.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MOTION_MS.imageFade, delay: entry.delay + LIVE_FILL_MS, easing: cssEasing('standard'), fill: 'backwards' });
    const stop = playWhenSeen(box.current, fade);
    return () => {
      stop();
      fade.cancel();
    };
  }, [entry.key]);
  return <span ref={box} data-testid="tras-el-llenado" className="inline-flex">{children}</span>;
}

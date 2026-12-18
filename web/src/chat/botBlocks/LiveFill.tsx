import { useLayoutEffect, useRef } from 'react';
import { cssEasing, LIVE_FILL_MS } from '@lilachat/shared';
import { useLiveFrom } from './liveCard';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const clamp = (share: number) => Math.min(1, Math.max(0, share));

/**
 * When the share changes while on screen, its element goes from the old look to the new one once (José 17/12), up or
 * down alike; the number beside it is already the real one. Reduced motion, or first seen: as it is.
 */
function useLiveMove<T extends Element>(part: string, share: number, look: (share: number) => Keyframe) {
  const element = useRef<T>(null);
  const from = useLiveFrom(part, share);
  useLayoutEffect(() => {
    if (from === null || reducedMotion() || typeof element.current?.animate !== 'function') return undefined;
    const move = element.current.animate([look(clamp(from)), look(clamp(share))], { duration: LIVE_FILL_MS, easing: cssEasing('standard') });
    return () => move.cancel();
    // Only a change of the value starts it; a render without one never does.
  }, [share]);
  return element;
}

/** The «m³ despachados» bar (block `progress`). */
export function LiveBarFill({ share, className }: { share: number; className: string }) {
  const bar = useLiveMove<HTMLDivElement>('bar', share, (value) => ({ width: `${value * 100}%` }));
  return <div ref={bar} data-testid="progreso-relleno" className={`h-full rounded-full ${className}`} style={{ width: `${Math.round(clamp(share) * 100)}%` }} />;
}

/** A tank's liquid (block `tank`): drawn full and scaled from its floor, so the level moves without re-drawing. */
export function LiveTankLiquid({ name, level, width, height, radius, paint }: { name: string; level: number; width: number; height: number; radius: number; paint: { fill: string } | { className: string } }) {
  const liquid = useLiveMove<SVGRectElement>(`tank:${name}`, level, (value) => ({ transform: `scaleY(${value})` }));
  return <rect ref={liquid} data-testid="tanque-liquido" x={1} y={0} width={width - 2} height={height} rx={radius} {...paint} style={{ transform: `scaleY(${clamp(level)})`, transformBox: 'fill-box', transformOrigin: 'bottom' }} />;
}

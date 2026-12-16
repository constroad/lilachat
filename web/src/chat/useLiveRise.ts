import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LiveArrivals, MOTION_MS, cssMotion, messageEnterFrom } from '@lilachat/shared';

/** The rows of the conversation as the list draws them, by the virtualizer's key. */
type Row = { key: string; own: boolean };

/**
 * The style of a row that arrives live (CHAT-MOTION e): mine rises from the
 * bar, someone else's also comes from its side. Nothing on opening, nor for a
 * page of history. The style is dropped once it played, so a row that mounts
 * again while scrolling stays still; with reduced motion the keyframes do not
 * exist (`index.css`).
 */
export function useLiveRise(rows: readonly Row[], context: { opening: boolean; atEnd: () => boolean }): (key: string) => CSSProperties | undefined {
  const [arrivals] = useState(() => new LiveArrivals());
  const seen = useRef<readonly Row[] | null>(null);
  const rising = useRef<Map<string, boolean>>(new Map());
  const [, settle] = useState(0);
  // Decided while drawing: the first frame of the row is already down and transparent.
  if (seen.current !== rows) {
    seen.current = rows;
    const fresh = arrivals.update(rows, { opening: context.opening, atEnd: context.atEnd(), reducedMotion: false }, Date.now());
    for (const key of fresh) rising.current.set(key, rows.find((row) => row.key === key)?.own ?? false);
  }
  useEffect(() => {
    if (rising.current.size === 0) return;
    const clock = setTimeout(() => {
      rising.current = new Map();
      settle((times) => times + 1);
    }, MOTION_MS.messageIn);
    return () => clearTimeout(clock);
  }, [rows]);
  return (key) => {
    const own = rising.current.get(key);
    if (own === undefined) return undefined;
    const from = messageEnterFrom(own);
    return { animation: `motion-rise ${cssMotion('messageIn')} both`, '--motion-rise': `${from.riseDp}px`, '--motion-shift': `${from.shiftXDp}px` } as CSSProperties;
  };
}

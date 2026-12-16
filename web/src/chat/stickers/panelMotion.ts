import type { CSSProperties } from 'react';

/**
 * The motion of the stickers panel on the web (José 15/12, prototype `out_o9/v5`,
 * `#stage[data-m~=sheet]`): the cells rise 10 px one after the other, 35 ms
 * apart, only the first ten. The keyframes are `oneui-stk-*` in `index.css`, inside
 * `prefers-reduced-motion: no-preference`: with reduced motion nothing moves. PURE.
 */
export const ITEM_STEP_MS = 35;
/** Only the first ten move; the rest are already there. */
export const MAX_STAGGERED = 10;
/** The class of an item that rises when it appears. */
export const RISE_CLASS = 'oneui-stk-rise';

/** The class and delay of the item at `index`: past the tenth it shows without moving. */
export function riseOf(index: number): { className: string; style?: CSSProperties } {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_STAGGERED) return { className: '' };
  return { className: RISE_CLASS, style: index ? { animationDelay: `${index * ITEM_STEP_MS}ms` } : undefined };
}

/**
 * The motion of the stickers panel, its editor and its sound sheet (José 15/12,
 * prototype `out_o9/v5`, `#stage[data-m~=sheet]` and `[data-m~=editor]`): the
 * sheet rises 40 px, and its cells rise 10 px one after the other, 35 ms apart,
 * only the first ten. It plays when something appears, never on a re-render,
 * and not at all with reduced motion. PURE: the Reanimated builders live in
 * `panelEntering.ts`.
 */
/** The curve of every One UI entry: cubic-bezier(.2,.9,.25,1). */
export const ONE_UI_CURVE = [0.2, 0.9, 0.25, 1] as const;
/** The sheet (or the editor) comes up this far, in this long. */
export const SHEET_RISE = { durationMs: 320, offset: 40 } as const;
/** Each cell of a grid or row of a list. */
export const ITEM_RISE = { durationMs: 340, offset: 10, stepMs: 35 } as const;
/** Only the first ten move; the rest are already there (a long grid would trail for seconds). */
export const MAX_STAGGERED = 10;

/** How long the item at `index` waits before rising; null: it shows without moving. */
export function riseDelayMs(index: number, reducedMotion = false): number | null {
  if (reducedMotion || !Number.isInteger(index) || index < 0 || index >= MAX_STAGGERED) return null;
  return index * ITEM_RISE.stepMs;
}

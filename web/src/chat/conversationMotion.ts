/**
 * When the chat screen moves (One UI redesign, batch 2, José 15/12, prototype
 * o9 v5 `#stage[data-m~=push|back|list]`). PURE: the components only add the
 * `oneui-*` classes of `index.css`; what decides is here.
 *
 * - `rise`: the messages of the first screen, staggered, once, when the chat
 *   shows. A message that arrives later or a page of older ones never rises.
 * - `back`: on a phone the list slides in only when a chat just closed, not on
 *   the first load.
 */

/** The prototype's stagger between two rows. */
export const RISE_STAGGER_MS = 35;
/** From the tenth row on they all start together: a tall screen never waits more than 315 ms. */
export const RISE_MAX_STEPS = 10;
/** The rise keyframe's length (`oneui-rise`, .36 s). */
export const RISE_DURATION_MS = 360;
/** After this the plan is dropped: a row that mounts again while scrolling does not rise again. */
export const RISE_WINDOW_MS = RISE_STAGGER_MS * (RISE_MAX_STEPS - 1) + RISE_DURATION_MS;
/** A list that mounts this soon after a chat closed is the way back from it. */
export const BACK_WINDOW_MS = 600;

/** Each row on screen at the first paint, and its delay. */
export type RisePlan = ReadonlyMap<string, number>;

/** A virtualizer key. */
type RowKey = string | number | bigint;
type PlacedRow = { key: RowKey; start: number; end: number };

/**
 * The rows the person sees when the chat first shows (the virtualizer also
 * mounts some above and below: those do not count), top-down, 35 ms apart.
 */
export function openingRisePlan(rows: readonly PlacedRow[], viewport: { top: number; bottom: number }): RisePlan {
  const seen = rows.filter((row) => row.end > viewport.top && row.start < viewport.bottom).sort((a, b) => a.start - b.start);
  return new Map(seen.map((row, index) => [String(row.key), Math.min(index, RISE_MAX_STEPS - 1) * RISE_STAGGER_MS]));
}

/** The row's delay, or `null` when it does not rise. */
export function riseDelayOf(plan: RisePlan | null, key: RowKey): number | null {
  return plan?.get(String(key)) ?? null;
}

/** Whether the phone's list is coming back from a chat (it closed `closedAt`) or just loading. */
export function listEntersBack(closedAt: number | null, now: number): boolean {
  if (closedAt === null) return false;
  const since = now - closedAt;
  return since >= 0 && since <= BACK_WINDOW_MS;
}

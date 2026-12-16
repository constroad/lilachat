/**
 * The chat's motion (José 15/12, One UI prototype `out_o9/v5`). PURE: the
 * curves and the decisions; `ChatOpeningMotion.tsx` plays them with Reanimated.
 * A motion only plays when something APPEARS, never on a re-render.
 */
import { MOTION_CURVES, MOTION_MS, RISE_DP } from '@lilachat/shared';

/** The prototype's ease-out, `cubic-bezier(.2,.9,.25,1)`. */
export const ONE_UI_EASE = [0.2, 0.9, 0.25, 1] as const;

/**
 * Opening a chat: its content rises 12 dp while it fades in, 280 ms, decelerating
 * (measured from Claude Code, José 15/12, `specs/CHAT-MOTION.spec.md` a). Until
 * then it came 28 dp from the right; over the native fade a sideways push read
 * as two movements.
 */
export const CHAT_PUSH = { rise: RISE_DP.screen, durationMs: MOTION_MS.screenEnter, curve: MOTION_CURVES.decelerate } as const;

/** The messages on screen when the chat opens: 10 dp up, one after the other. */
export const RISE = { distance: 10, durationMs: 360, staggerMs: 35, maxItems: 10 } as const;

/** idle: nothing to rise yet; armed: the list is placed out of sight; go: it showed (once). */
export type RisePhase = 'idle' | 'armed' | 'go';

/**
 * The delay of each cell that rises, by key: the last `max` (the conversation
 * opens at its end), staggered top to bottom.
 */
export function riseDelaysAtOpen(keys: readonly string[], max: number = RISE.maxItems): ReadonlyMap<string, number> {
  const last = keys.slice(Math.max(0, keys.length - max));
  return new Map(last.map((key, index) => [key, index * RISE.staggerMs]));
}

/**
 * The opening's phase after a render of the list. It arms only once the list
 * hides itself with its rows (the render where the rows arrive still says
 * «revealed»), goes when it shows, and never plays again.
 */
export function nextRisePhase(phase: RisePhase, list: { hasRows: boolean; revealed: boolean }): RisePhase {
  if (phase === 'idle') return list.hasRows && !list.revealed ? 'armed' : 'idle';
  if (phase === 'armed') return list.revealed ? 'go' : 'armed';
  return 'go';
}

/** Whether a cell mounting now rises: drawn while armed and among the last ones at the opening. */
export function risesOnMount(phase: RisePhase, delays: ReadonlyMap<string, number>, key: string): boolean {
  return phase === 'armed' && delays.has(key);
}

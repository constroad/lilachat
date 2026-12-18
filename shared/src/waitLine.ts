import type { EphemeralAnswer } from './botCommands.js';

/**
 * What the wait says while an app or Lila works (José 17/12 via Lumi, «Sí, las tres primeras»): who works, in Spanish,
 * what it does only when that is really what happens, and the real seconds since it was asked. Before, an open answer
 * showed three bare dots. At `PENDING_GIVE_UP_MS` the screen gives up and says so (`giveUpPending`).
 */
export type WaitAsked = Pick<EphemeralAnswer, 'appName' | 'command' | 'action'>;

/** Commands whose only work is one thing we know: the wait names it. */
const DOING: Record<string, string> = { clima: 'Consultando el clima…' };

/** Past this the line adds that it takes longer than usual; the give-up comes later. */
export const WAIT_SLOW_MS = 20_000;
export const WAIT_SLOW_TEXT = 'Demora un poco más de lo usual';

export const waitWords = (asked: WaitAsked): string => (asked.command && DOING[asked.command]) || `${asked.appName} está trabajando…`;

export function waitLine(asked: WaitAsked, since: number | undefined, now: number): { words: string; seconds: string; slow: boolean } {
  const elapsed = since === undefined ? 0 : Math.max(0, now - since);
  const whole = Math.floor(elapsed / 1000);
  return { words: waitWords(asked), seconds: since !== undefined && whole >= 1 ? `${whole} s` : '', slow: since !== undefined && elapsed >= WAIT_SLOW_MS };
}

/**
 * The lanes of a thread (José 23/12: the client's order card carries a plant thread and a site thread). A thread is
 * still one: a lane is a tag on an app's reply (`thread_lane`), and a row of the card that names a lane (`rows[].lane`)
 * opens the card's thread showing only that lane. The thread's chip keeps showing all of it. Pure.
 */

const LANE = /^[a-z][a-z0-9_-]{0,23}$/;

/** A lane is a short lowercase word («planta», «obra»); anything else is no lane. */
export function threadLaneOf(value: unknown): string | undefined {
  return typeof value === 'string' && LANE.test(value) ? value : undefined;
}

/** The replies of one lane, in order; with no lane, the same list. */
export function repliesOfLane<M extends { seq: number; hiloCarril?: string }>(replies: M[], lane: string | undefined): M[] {
  if (!lane) return replies;
  return replies.filter((reply) => reply.hiloCarril === lane).sort((a, b) => a.seq - b.seq);
}

/** A lane of a card's thread, as a row of the card names it (José 23/12: the order's plant and site threads). */
export type ThreadLane = { lane: string; title: string };

export const EMPTY_LANE = 'Todavía no hay nada aquí.';

/** The lane a row opens, titled with the row's label or, without one, the lane word capitalized; none when it is not a lane. */
export function threadLaneFor(lane: unknown, label?: string): ThreadLane | undefined {
  const word = threadLaneOf(lane);
  if (!word) return undefined;
  return { lane: word, title: label?.trim() || word.charAt(0).toUpperCase() + word.slice(1) };
}

/**
 * What an open thread shows: the whole thread with its composer, or one lane (the app's reel) with only its replies,
 * the row's title, no composer and a quiet line when nothing came yet.
 */
export function threadViewOf<M extends { seq: number; hiloCarril?: string }>(replies: readonly M[], lane: ThreadLane | undefined): { replies: readonly M[]; title: string; composer: boolean; empty: string | null } {
  if (!lane) return { replies, title: 'Hilo', composer: true, empty: null };
  const shown = repliesOfLane([...replies], lane.lane);
  return { replies: shown, title: lane.title, composer: false, empty: shown.length ? null : EMPTY_LANE };
}

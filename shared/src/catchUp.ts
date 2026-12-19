/**
 * When to offer Lila's «Ponme al día». PURE.
 *
 * José, 18/10: it showed with «1 mensaje sin leer», read at a glance, and call lines counted as messages (audit
 * §46.3). It is offered with 10 or more real messages of others among the unread: no notices or calls (`system`),
 * nothing of one's own, nothing deleted.
 */
export const CATCH_UP_MIN = 10;

export function catchUpCount(
  messages: readonly { senderId: string; kind?: string; deletedAt?: string }[],
  unread: number,
  me: string
): number {
  if (unread <= 0) return 0;
  return messages.slice(-unread).filter((message) => message.kind !== 'system' && message.senderId !== me && !message.deletedAt).length;
}

/** Whether it is offered. Whoever read down to the end already read it: summarizing it makes no sense (José, 18/10). */
export function offerCatchUp(count: number, readToEnd: boolean): boolean {
  return count >= CATCH_UP_MIN && !readToEnd;
}

/** Where the band is (José 18/12, the approved prototype): one line on offer, Lila reading, her summary, folding away. */
export type CatchUpPhase = 'offered' | 'loading' | 'summary' | 'folding' | 'gone';
export type CatchUpEvent = 'ask' | 'answer' | 'close' | 'readToEnd' | 'folded';

/** What each event does. Reading to the end folds only an offer: a summary asked for stays until «Listo». */
export function catchUpNext(phase: CatchUpPhase, event: CatchUpEvent, count = CATCH_UP_MIN): CatchUpPhase {
  if (event === 'ask') return phase === 'offered' ? 'loading' : phase;
  if (event === 'answer') return phase === 'loading' ? 'summary' : phase;
  if (event === 'folded') return phase === 'folding' ? 'gone' : phase;
  // An offer that was never drawn just goes: folding it drew «0 sin leer» on reaching the end (José 18/12).
  if (event === 'readToEnd') return phase === 'offered' ? (catchUpShows(count, phase) ? 'folding' : 'gone') : phase;
  return phase === 'folding' || phase === 'gone' ? phase : 'folding';
}

/** Whether the band is drawn: an offer only with enough to summarize; the rest until it has folded. */
export function catchUpShows(count: number, phase: CatchUpPhase): boolean {
  if (phase === 'gone') return false;
  return phase !== 'offered' || count >= CATCH_UP_MIN;
}

/** Where it folds to before it leaves: from its top edge, a little narrower and much shorter. */
export const CATCH_UP_FOLD = { scaleX: 0.92, scaleY: 0.6 } as const;
export const CATCH_UP_WAIT_TEXT = 'Obrix está leyendo el chat…';
export const CATCH_UP_ONLY_YOU = 'Solo tú lo ves';
export const CATCH_UP_FAILED = 'Obrix no pudo responder ahora.';
export const CATCH_UP_OFFLINE = 'Sin conexión con Obrix. Inténtalo de nuevo.';
/** The request's cap: the seconds stop with it. */
export const CATCH_UP_TIMEOUT_MS = 40_000;

/** The band's line: how many, and what Lila is doing once asked. */
export function catchUpLine(count: number, phase: CatchUpPhase): { title: string; detail: string } {
  return { title: `${count} sin leer`, detail: phase === 'loading' || phase === 'summary' ? ' · Obrix te pone al día' : '' };
}

/** The real seconds Lila has been reading, from 1 s; nothing before. */
export function catchUpSeconds(since: number, now: number): string {
  const seconds = Math.floor((now - since) / 1000);
  return seconds >= 1 ? `${seconds} s` : '';
}

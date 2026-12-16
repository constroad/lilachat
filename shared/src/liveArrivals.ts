import { shouldAnimateArrival } from './chatMotion.js';

/**
 * Which rows just arrived live, so their cell plays the arrival once
 * (José 15/12, `specs/CHAT-MOTION.spec.md` e). PURE: the list decides, the
 * cell asks. A row's key stays the same from pending to sent, so a message
 * never arrives twice; an arrival nobody claimed expires.
 */
export const ARRIVAL_TTL_MS = 1500;
/** The rows that arrive and are laid out within this are followed with a glide. */
export const GLIDE_WINDOW_MS = 400;

export type Arrival = { own: boolean; at: number };

export class LiveArrivals {
  private pending = new Map<string, Arrival>();
  private known: ReadonlySet<string> = new Set();
  private lastAt = Number.NEGATIVE_INFINITY;

  /**
   * The list's keys after a render. The first call only learns them (the chat
   * is opening); later, the new ones at the end are arrivals when the engine
   * says so (at the end, few, not opening, motion allowed).
   */
  update(cells: readonly { key: string; own: boolean }[], context: { opening: boolean; atEnd: boolean; reducedMotion: boolean }, now: number): string[] {
    const first = this.known.size === 0;
    const fresh = cells.filter((cell) => !this.known.has(cell.key));
    this.known = new Set(cells.map((cell) => cell.key));
    if (first) return [];
    // Only rows added at the END are live; a page of history arrives at the start.
    const tail = fresh.filter((cell) => cells.indexOf(cell) >= cells.length - fresh.length);
    if (tail.length !== fresh.length) return [];
    // What I send is always seen: the list goes down to it from wherever it was, and a pick of photos comes whole.
    const mine = tail.length > 0 && tail.every((cell) => cell.own);
    if (!shouldAnimateArrival({ ...context, atEnd: context.atEnd || mine, arrived: mine ? 1 : tail.length })) return [];
    this.lastAt = now;
    for (const cell of tail) this.pending.set(cell.key, { own: cell.own, at: now });
    return tail.map((cell) => cell.key);
  }

  /** Whether `take` would answer: a cell that mounts for an arrival is transparent from its first frame. */
  expects(key: string, now: number): boolean {
    const arrival = this.pending.get(key);
    return arrival !== undefined && now - arrival.at <= ARRIVAL_TTL_MS;
  }

  /** The cell's question when it shows a key: an arrival is answered once. */
  take(key: string, now: number): Arrival | null {
    const arrival = this.pending.get(key);
    if (!arrival) return null;
    this.pending.delete(key);
    return now - arrival.at <= ARRIVAL_TTL_MS ? arrival : null;
  }

  /** A row arrived a moment ago: the list glides to the end instead of jumping. */
  justArrived(now: number): boolean {
    return now - this.lastAt <= GLIDE_WINDOW_MS;
  }
}

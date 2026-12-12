/** Quiet time of the content height before the list is shown (FlashList measures the rows above in a few frames). */
export const SETTLE_MS = 120;
/** Without a first layout it never stays blank longer than this (a slow phone lays out a channel of cards in over 1 s). */
export const MAX_HIDDEN_MS = 1500;
/**
 * After the first layout, at most this long for the heights to settle. The cap used to count from the
 * opening: a slow first layout (emulator, cold: 1 s) was shown at once, mid-measure, and jumped (José 12/12).
 */
export const MAX_SETTLING_MS = 700;

/**
 * When to show the conversation on entering (José, 21/10: «el salto al abrir
 * los chats»): after the list's first layout AND once its content height has
 * stopped changing, so the position correction never happens on screen.
 */
export class RevealWhenSettled {
  private loadedAt: number | null = null;
  private lastChangeAt: number | null = null;
  private height = -1;
  private isShown = false;

  constructor(private readonly startedAt: number) {}

  /** The first layout: the heights measured before it were estimates, so the quiet time starts here. */
  load(now: number): void {
    this.loadedAt = now;
    this.lastChangeAt = Math.max(this.lastChangeAt ?? now, now);
  }

  /** Placed and shown: from now on nothing places it again (José 12/12: it jumped after showing). */
  shown(): void {
    this.isShown = true;
  }

  size(height: number, now: number): void {
    if (height === this.height) return;
    this.height = height;
    this.lastChangeAt = now;
  }

  check(now: number): 'wait' | 'reveal' | 'done' {
    if (this.isShown) return 'done';
    if (this.loadedAt === null || this.lastChangeAt === null) return now - this.startedAt >= MAX_HIDDEN_MS ? 'reveal' : 'wait';
    if (now - this.loadedAt >= MAX_SETTLING_MS) return 'reveal';
    return now - this.lastChangeAt >= SETTLE_MS ? 'reveal' : 'wait';
  }
}

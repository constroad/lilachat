/** How far (dp) from the end still counts as being at the end of a thread. */
const END_GAP_DP = 24;
/** Below this speed at release there is no fling: the list stays where the finger left it. */
const FLING_SPEED = 0.05;

export type ScrollMeasure = { offset: number; viewport: number; content: number };

/**
 * Whether the thread's list follows its end. It opens at the end and stays
 * there while rows are measured or replies arrive, until the person moves it.
 * Before (10/12) any change of height went to the end, wherever the person was:
 * going up measures the older rows, and the list was pulled back down.
 */
export class ThreadListEnd {
  private following = true;
  private moving = false;

  follows(): boolean {
    return this.following;
  }

  /** The finger has the list: nothing else moves it. */
  startDrag(): void {
    this.moving = true;
    this.following = false;
  }

  /** Released: a fling goes on by itself, so it decides when it stops. */
  endDrag(measure: ScrollMeasure, speed: number): void {
    if (Math.abs(speed) < FLING_SPEED) this.endMove(measure);
  }

  /** The list stopped. A scroll made by the app also ends here, and decides nothing. */
  endMove({ offset, viewport, content }: ScrollMeasure): void {
    if (!this.moving) return;
    this.moving = false;
    this.following = content - (offset + viewport) <= END_GAP_DP;
  }

  /** Another thread opened, or something of mine was sent. */
  stick(): void {
    this.moving = false;
    this.following = true;
  }
}

import { MARGEN_DEL_FINAL_PX } from './filasDeLaConversacion';

/**
 * Whether the conversation follows its end. José 10/12: going up slowly, the
 * list came back down again and again. It counted as «at the end» anywhere in
 * the last 160 px, and measuring the rows that came in above moved it there.
 * Now what the PERSON does decides: going up lets go at once, whatever the
 * distance; coming down near the end, or reaching it, follows again. PURE.
 */
export type ScrollDirection = 'up' | 'down';
export type Intent = ScrollDirection | 'drag';

/** The very end; a fraction of a pixel is left over with the browser's zoom. */
export const END_GAP_PX = 2;
/** The list's padding under the last message (`py-4`): with no more than this left, that message is whole on screen. */
export const LAST_MESSAGE_SHOWN_PX = 16;
/** How long a gesture counts as the reason of a scroll. */
export const INTENT_WINDOW_MS = 1000;

export function followsTheEnd(params: { gap: number; following: boolean; intent: Intent | null }): boolean {
  const { gap, following, intent } = params;
  if (intent === 'up') return false;
  if (gap <= END_GAP_PX) return true;
  if (intent === 'drag') return false;
  if (intent === 'down' && gap < MARGEN_DEL_FINAL_PX) return true;
  // No gesture: the browser moved it by itself (a photo that loaded), and that is not «went up to read».
  return following;
}

/**
 * Whether the person has something further down to go to: the «bajar» arrow.
 * Not following the end is not enough (José 16/12): taken to a pinned message
 * of the last screen, the list is let go AND at the end.
 */
export function awayFromEnd(params: { gap: number; following: boolean; inWindow: boolean }): boolean {
  return params.inWindow || (!params.following && params.gap > LAST_MESSAGE_SHOWN_PX);
}

/** The last gesture of the person on the list, which expires. */
export class ScrollIntent {
  private last: { intent: Intent; at: number } | null = null;
  private touchY: number | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  note(intent: Intent | null): void {
    if (intent) this.last = { intent, at: this.now() };
  }

  /** The finger drags the content: moving down the screen goes up the conversation. */
  touchStart(y: number): void {
    this.touchY = y;
  }

  touchMove(y: number): void {
    if (this.touchY !== null && y !== this.touchY) this.note(y > this.touchY ? 'up' : 'down');
    this.touchY = y;
  }

  current(): Intent | null {
    return this.last && this.now() - this.last.at < INTENT_WINDOW_MS ? this.last.intent : null;
  }
}

export function wheelDirection(event: { deltaY: number; ctrlKey: boolean }): ScrollDirection | null {
  if (event.ctrlKey || event.deltaY === 0) return null;
  return event.deltaY < 0 ? 'up' : 'down';
}

const KEYS: Record<string, ScrollDirection> = { ArrowUp: 'up', PageUp: 'up', Home: 'up', ArrowDown: 'down', PageDown: 'down', End: 'down' };

export function keyDirection(event: { key: string; shiftKey: boolean }): ScrollDirection | null {
  if (event.key === ' ') return event.shiftKey ? 'up' : 'down';
  return KEYS[event.key] ?? null;
}

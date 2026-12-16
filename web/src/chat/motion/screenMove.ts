import { flushSync } from 'react-dom';
import { resolveVisiblePanel } from '../../layout';

/**
 * Entering and leaving a chat on a phone, both screens at once as in the app
 * (CHAT-MOTION a): the chat slides over the list, and slides off it. With only
 * the CSS of the screen that mounts, the one leaving vanished at once and the
 * list came back over black (José 16/12). The browser keeps a picture of the
 * one that leaves (View Transitions); without that, the CSS stays as it was.
 */
type Direction = 'open' | 'back';
type ViewTransition = { finished: Promise<void> };
type DocumentWithMoves = Document & { startViewTransition?: (update: () => void) => ViewTransition };

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Which way it moves, or `null`: one chat to another, two panels side by side. PURE. */
export function screenMoveOf(from: string | null, to: string | null, width: number): Direction | null {
  const before = resolveVisiblePanel({ width, selectedChatId: from });
  const after = resolveVisiblePanel({ width, selectedChatId: to });
  if (before === after || before === 'both') return null;
  return after === 'conversation' ? 'open' : 'back';
}

/** Runs the change of screen with its movement. */
export function moveScreen(direction: Direction | null, update: () => void): void {
  const page = document as DocumentWithMoves;
  if (!direction || typeof page.startViewTransition !== 'function' || reducedMotion() || document.visibilityState !== 'visible') return update();
  const root = document.documentElement;
  root.dataset.screenMove = direction;
  const move = page.startViewTransition(() => flushSync(update));
  // A second move takes the place of the first, which then only cleans up after itself.
  const clean = () => {
    if (current === move) delete root.dataset.screenMove;
  };
  current = move;
  move.finished.then(clean, clean);
}
let current: ViewTransition | null = null;

/** Whether the browser is moving the screens itself: then the screen that mounts does not move as well. */
export const screensMoveTogether = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.screenMove !== undefined;

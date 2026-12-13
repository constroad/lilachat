import { useCallback, useEffect, useRef, useState } from 'react';
import { OPENING_HOLD_MS } from './openingHold';
import { MAX_HIDDEN_MS, RevealWhenSettled, SETTLE_MS } from './revealWhenSettled';

/**
 * Whether an opening thread may show: once the server answered with its
 * replies, or past the cap (José 12/12: it showed the replies on the phone,
 * then the server's arrived and it jumped to the end). Pure.
 */
export function threadMayShow(repliesReady: boolean, elapsedMs: number): boolean {
  return repliesReady || elapsedMs >= OPENING_HOLD_MS;
}

/**
 * The thread's list stays hidden until its replies are here and its height
 * stopped changing (`RevealWhenSettled`, the chat's rule), and shows ONCE,
 * already at the end. A new thread (`threadKey`) hides it again.
 */
export function useThreadReveal(threadKey: string | null, repliesReady: boolean): { revealed: boolean; onContentSize: (height: number) => void } {
  const [revealed, setRevealed] = useState(false);
  const settle = useRef(new RevealWhenSettled(Date.now()));
  const openedAt = useRef(Date.now());
  const laidOut = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readyRef = useRef(repliesReady);
  readyRef.current = repliesReady;

  const tryReveal = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    const now = Date.now();
    const verdict = settle.current.check(now);
    if (verdict === 'done') return;
    if (verdict === 'wait' || !threadMayShow(readyRef.current, now - openedAt.current)) {
      timer.current = setTimeout(tryReveal, SETTLE_MS);
      return;
    }
    settle.current.shown();
    requestAnimationFrame(() => requestAnimationFrame(() => setRevealed(true)));
  }, []);

  useEffect(() => {
    if (threadKey === null) return;
    setRevealed(false);
    openedAt.current = Date.now();
    settle.current = new RevealWhenSettled(openedAt.current);
    laidOut.current = false;
    const cap = setTimeout(tryReveal, MAX_HIDDEN_MS);
    return () => {
      clearTimeout(cap);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [threadKey, tryReveal]);

  const onContentSize = useCallback(
    (height: number) => {
      const now = Date.now();
      if (!laidOut.current) {
        laidOut.current = true;
        settle.current.load(now);
      }
      settle.current.size(height, now);
      tryReveal();
    },
    [tryReveal]
  );
  return { revealed, onContentSize };
}

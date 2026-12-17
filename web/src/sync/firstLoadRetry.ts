import { useEffect } from 'react';

/**
 * José 17/12: the server stopped answering for 20 minutes (the mini was overloaded). The list's first load gave
 * up after its 30 s and nothing asked again until he left the app and came back. Now it asks again by itself,
 * spaced out, only with the app in front, until one load is good.
 */
const STEPS_MS = [2_000, 4_000, 8_000, 15_000];
export const firstLoadRetryDelay = (attempt: number): number => STEPS_MS[Math.min(attempt, STEPS_MS.length - 1)]!;

/** `load` answers whether it got the list; it is not asked again once it did, nor while the app is behind. */
export function useRetryUntilLoaded(load: () => Promise<boolean>, ready: boolean): void {
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      if (document.visibilityState !== 'visible') return schedule();
      if (!(await load()) && alive) schedule();
    };
    const schedule = () => {
      if (!alive) return;
      timer = setTimeout(() => void run(), firstLoadRetryDelay(attempt));
      attempt += 1;
    };
    void run();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [load, ready]);
}

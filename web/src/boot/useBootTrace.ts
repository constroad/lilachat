import { useEffect } from 'react';
import { GIVE_UP_BOOT_MS, markBoot, sendBootTrace } from './bootTrace';

/** The chats are on screen: the opening's trace goes if it was slow; without them, it goes when the wait gives up. */
export function useBootTrace(jwt: string, painted: boolean): void {
  useEffect(() => {
    if (!jwt) return;
    if (painted) {
      markBoot('rows');
      return sendBootTrace(jwt);
    }
    const timer = setTimeout(() => sendBootTrace(jwt), Math.max(0, GIVE_UP_BOOT_MS - performance.now()) + 100);
    return () => clearTimeout(timer);
  }, [jwt, painted]);
}

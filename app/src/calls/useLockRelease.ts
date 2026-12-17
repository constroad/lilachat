import { useEffect, useRef } from 'react';
import { llamadaNativa } from '../../modules/llamada-entrante/src';

/** PURE: whether the app goes back behind the lock now. */
export const releasesLock = (call: { was: boolean; is: boolean; other: boolean }): boolean => call.was && !call.is && !call.other;

/**
 * What opened the app over the lock is over: it goes back behind it. Only AFTER something was going on (17/12): at
 * the first render nothing is yet, and letting go there turned the screen off one second after a call had opened the
 * closed app, before its ring arrived. A tap that never becomes a call lets go by itself (`useCall`, `useGroupRinging`).
 */
export function useLockRelease(busy: boolean, otherCall = false) {
  const wasBusy = useRef(false);
  useEffect(() => {
    if (releasesLock({ was: wasBusy.current, is: busy, other: otherCall })) llamadaNativa.soltarBloqueo();
    wasBusy.current = busy;
  }, [busy, otherCall]);
}

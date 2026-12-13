import { useEffect, useState } from 'react';
import { useNetworkState } from 'expo-network';
import { holdOpening, OPENING_HOLD_MS, type OpeningState } from './openingHold';

/** `holdOpening` over the time since this chat opened. */
export function useOpeningHold(state: Omit<OpeningState, 'elapsedMs' | 'offline'>): boolean {
  const [expired, setExpired] = useState(false);
  const offline = useIsOffline();
  useEffect(() => {
    const timer = setTimeout(() => setExpired(true), OPENING_HOLD_MS);
    return () => clearTimeout(timer);
  }, []);
  return holdOpening({ ...state, offline, elapsedMs: expired ? OPENING_HOLD_MS : 0 });
}

/** True only when the phone says there is no network; unknown counts as online. */
export function useIsOffline(): boolean {
  return useNetworkState().isConnected === false;
}

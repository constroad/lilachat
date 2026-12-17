import { useCallback, useEffect, useState } from 'react';
import type { SharedLocation } from '@lilachat/shared';

const FIX_TIMEOUT_MS = 15_000;
/** A fix this recent is good enough to share (ms). */
const FIX_MAX_AGE_MS = 10_000;

export type BrowserPlace = { state: 'locating' } | { state: 'denied' } | { state: 'error' } | { state: 'ready'; location: SharedLocation };

/** Where this device is, as the browser says it; `retry` asks again (after allowing it in the browser). */
export function useBrowserPlace(): { place: BrowserPlace; retry: () => void } {
  const [place, setPlace] = useState<BrowserPlace>({ state: 'locating' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    const settle = (next: BrowserPlace) => alive && setPlace(next);
    setPlace({ state: 'locating' });
    if (!navigator.geolocation) settle({ state: 'error' });
    else
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => settle({ state: 'ready', location: { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy } }),
        (failure) => settle({ state: failure.code === failure.PERMISSION_DENIED ? 'denied' : 'error' }),
        { enableHighAccuracy: true, timeout: FIX_TIMEOUT_MS, maximumAge: FIX_MAX_AGE_MS },
      );
    return () => {
      alive = false;
    };
  }, [attempt]);
  return { place, retry: useCallback(() => setAttempt((count) => count + 1), []) };
}

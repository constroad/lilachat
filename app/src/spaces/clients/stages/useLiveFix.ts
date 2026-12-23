import { useEffect, useState } from 'react';
import * as Location from 'expo-location';
import type { StageFix } from '@lilachat/shared';

export type LiveFix = { fix: StageFix | null; denied: boolean };
const EVERY_M = 1;

/**
 * Where the phone is while the stage is on screen (José 23/12: the GPS is automatic and its ±N m is always
 * visible): the «while in use» permission, the last known point at once, then every reading. It stops when
 * the screen goes; nothing runs in the background.
 */
export function useLiveFix(active: boolean): LiveFix {
  const [state, setState] = useState<LiveFix>({ fix: null, denied: false });
  useEffect(() => {
    if (!active) return;
    let alive = true;
    let watch: Location.LocationSubscription | null = null;
    const take = (position: Location.LocationObject | null) => {
      if (alive && position) setState({ fix: { lat: position.coords.latitude, lng: position.coords.longitude, accuracyM: position.coords.accuracy ?? null }, denied: false });
    };
    void (async () => {
      const permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
      if (!alive) return;
      if (permission?.status !== 'granted') return setState({ fix: null, denied: true });
      take(await Location.getLastKnownPositionAsync().catch(() => null));
      const subscription = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: EVERY_M }, take).catch(() => null);
      if (alive) watch = subscription;
      else subscription?.remove();
    })();
    return () => {
      alive = false;
      watch?.remove();
    };
  }, [active]);
  return state;
}

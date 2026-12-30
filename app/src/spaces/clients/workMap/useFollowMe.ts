import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { courseBetween, type WorkMapPoint } from '@lilachat/shared';

export type FollowFix = { point: WorkMapPoint; accuracyM: number | null; headingDeg: number | null };
export type FollowMe = { fix: FollowFix | null; denied: boolean };

/** Metres the phone moves before it reports again: a walk reads as a line, not as jumps. */
const EVERY_M = 1;
/** Under this speed (m/s) the compass heading of the GPS is noise: the walk's own course is used. */
const MOVING_MPS = 0.5;

/** The GPS heading while she moves; else the course between the last fixes far enough apart. */
function headingOf(position: Location.LocationObject, from: WorkMapPoint | null, to: WorkMapPoint): number | null {
  const { heading, speed } = position.coords;
  if (heading !== null && heading >= 0 && speed !== null && speed > MOVING_MPS) return heading;
  return from ? courseBetween(from, to) : null;
}

/**
 * «Seguirme» on the work map (José 30/12): the «while in use» permission and every reading while the map shows her.
 * Foreground only: the watch stops when the app goes to the background and comes back with it; nothing tracks her
 * with the screen off (ruled out with José).
 */
export function useFollowMe(on: boolean): FollowMe {
  const [state, setState] = useState<FollowMe>({ fix: null, denied: false });
  const [active, setActive] = useState(AppState.currentState === 'active');
  const lastCourse = useRef<{ point: WorkMapPoint; heading: number | null } | null>(null);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (next) => setActive(next === 'active'));
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!on) {
      lastCourse.current = null;
      setState((before) => (before.fix || before.denied ? { fix: null, denied: false } : before));
      return;
    }
    if (!active) return;
    let alive = true;
    let watch: Location.LocationSubscription | null = null;
    const take = (position: Location.LocationObject | null) => {
      if (!alive || !position) return;
      const point = { lat: position.coords.latitude, lng: position.coords.longitude };
      const before = lastCourse.current;
      const heading = headingOf(position, before?.point ?? null, point);
      // The course keeps its last good value while she stands still, and its point only moves once it is computed.
      if (heading !== null || !before) lastCourse.current = { point, heading: heading ?? before?.heading ?? null };
      setState({ fix: { point, accuracyM: position.coords.accuracy ?? null, headingDeg: heading ?? before?.heading ?? null }, denied: false });
    };
    void (async () => {
      const permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
      if (!alive) return;
      if (permission?.status !== 'granted') return setState({ fix: null, denied: true });
      take(await Location.getLastKnownPositionAsync().catch(() => null));
      const subscription = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: EVERY_M }, take).catch((failure: Error) => {
        console.warn('work map: follow watch failed', failure.name);
        return null;
      });
      if (alive) watch = subscription;
      else subscription?.remove();
    })();
    return () => {
      alive = false;
      watch?.remove();
    };
  }, [on, active]);
  return state;
}

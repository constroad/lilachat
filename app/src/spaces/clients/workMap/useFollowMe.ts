import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { courseBetween, GPS_WAIT_MS, gpsTimeoutMessage, type WorkMapPoint } from '@lilachat/shared';
import { registrarError } from '../../../diagnostico/diagnostico';

export type FollowFix = { point: WorkMapPoint; accuracyM: number | null; headingDeg: number | null; /** From the network, not the GPS (indoors). */ coarse?: boolean };
/** `slow`: no fix after `GPS_WAIT_MS`; `retry` starts the watch again (José 31/12, indoors). */
export type FollowMe = { fix: FollowFix | null; denied: boolean; slow: boolean; /** The phone's location is off (the watch failed). */ off: boolean; retry: () => void };

/** The wait goes up to LilaStore once per run of the app, not at every «Reintentar». */
let waitReported = false;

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
  const [state, setState] = useState<{ fix: FollowFix | null; denied: boolean }>({ fix: null, denied: false });
  const [slow, setSlow] = useState(false);
  const [off, setOff] = useState(false);
  const [round, setRound] = useState(0);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const lastCourse = useRef<{ point: WorkMapPoint; heading: number | null } | null>(null);
  // The phone's location off: Google's «turn on location» dialog takes the app to the background and back. Asking
  // again on that return showed the dialog again, without end (emulator 31/12): only «Reintentar» asks again.
  const blocked = useRef(false);
  // Android opens its permission screen on every ask, granted or not: the app goes to the background and back, and
  // that return re-ran this effect, which asked again — for ever on a Samsung (José 31/12: «Buscando tu ubicación…»
  // with no end, the watch and the 15 s wait never lived). The opening and «Reintentar» ask; a return only reads.
  const askedRound = useRef<number | null>(null);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (next) => setActive(next === 'active'));
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!on) {
      askedRound.current = null;
      lastCourse.current = null;
      setState((before) => (before.fix || before.denied ? { fix: null, denied: false } : before));
      setSlow(false);
      return;
    }
    if (!active || blocked.current) return;
    let alive = true;
    let precise = false;
    let watch: Location.LocationSubscription | null = null;
    const take = (position: Location.LocationObject | null) => {
      if (!alive || !position) return;
      precise = true;
      const point = { lat: position.coords.latitude, lng: position.coords.longitude };
      const before = lastCourse.current;
      const heading = headingOf(position, before?.point ?? null, point);
      // The course keeps its last good value while she stands still, and its point only moves once it is computed.
      if (heading !== null || !before) lastCourse.current = { point, heading: heading ?? before?.heading ?? null };
      setState({ fix: { point, accuracyM: position.coords.accuracy ?? null, headingDeg: heading ?? before?.heading ?? null }, denied: false });
    };
    // Indoors the GPS may never answer: say so, ask the network for a coarse reading, and report the wait once.
    const waited = setTimeout(() => {
      if (!alive || precise || blocked.current) return;
      setSlow(true);
      void Location.getForegroundPermissionsAsync().then((permission) => {
        if (waitReported) return;
        waitReported = true;
        void registrarError(new Error(gpsTimeoutMessage({ waitedMs: GPS_WAIT_MS, permission: permission.status, accuracy: 'BestForNavigation' })), 'gps');
      }).catch(() => undefined);
      void Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).then((position) => {
        if (!alive || precise) return;
        setState({ fix: { point: { lat: position.coords.latitude, lng: position.coords.longitude }, accuracyM: position.coords.accuracy ?? null, headingDeg: null, coarse: true }, denied: false });
      }).catch(() => undefined);
    }, GPS_WAIT_MS);
    const ask = askedRound.current !== round;
    askedRound.current = round;
    void (async () => {
      const permission = await (ask ? Location.requestForegroundPermissionsAsync() : Location.getForegroundPermissionsAsync()).catch(() => null);
      if (!alive) return;
      if (permission?.status !== 'granted') return setState({ fix: null, denied: true });
      take(await Location.getLastKnownPositionAsync().catch(() => null));
      const subscription = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: EVERY_M }, take).catch((failure: Error) => {
        console.warn('work map: follow watch failed', failure.name);
        if (alive) {
          blocked.current = true;
          setOff(true);
          setSlow(true);
        }
        return null;
      });
      if (alive) watch = subscription;
      else subscription?.remove();
    })();
    return () => {
      alive = false;
      clearTimeout(waited);
      watch?.remove();
    };
  }, [on, active, round]);
  const retry = useCallback(() => {
    blocked.current = false;
    setOff(false);
    setSlow(false);
    setRound((now) => now + 1);
  }, []);
  return useMemo(() => ({ ...state, slow: slow && !state.fix, off: off && !state.fix, retry }), [state, slow, off, retry]);
}

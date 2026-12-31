import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import maplibregl from 'maplibre-gl/dist/maplibre-gl-csp';
import { accuracyRingCollection, courseBetween, followAfter, followWaitText, GPS_WAIT_MS, headingConeCollection, myLocationCollection, MY_ACCURACY_FILL_PAINT, MY_HEADING_FILL_PAINT, placeOnPlan, planPlaceText, type FollowMode, type PlanPlace, type WorkMapPoint, type WorkMapStreet } from '@lilachat/shared';
import { ME } from './workMapLabels';

type FillSpec = maplibregl.FillLayerSpecification;
export type FollowFixWeb = { point: WorkMapPoint; accuracyM: number | null; headingDeg: number | null; /** From the network, not the GPS. */ coarse?: boolean };
type Fix = FollowFixWeb;

const ACCURACY = 'work-map-me-accuracy';
const HEADING = 'work-map-me-heading';
/** Close enough to see which side of the road she walks on, like the APK. */
const FOLLOW_ZOOM = 17.5;
const MOVING_MPS = 0.5;

/** The ±N m ring and the heading beam, under the blue dot (`addMyLocationLayers` goes after these). */
export function addFollowLayers(map: maplibregl.Map) {
  map.addSource(ACCURACY, { type: 'geojson', data: accuracyRingCollection(null, null) });
  map.addLayer({ id: `${ACCURACY}-fill`, type: 'fill', source: ACCURACY, paint: MY_ACCURACY_FILL_PAINT as FillSpec['paint'] });
  map.addSource(HEADING, { type: 'geojson', data: headingConeCollection(null, null) });
  map.addLayer({ id: `${HEADING}-fill`, type: 'fill', source: HEADING, paint: MY_HEADING_FILL_PAINT as FillSpec['paint'] });
}

type SourceData = Parameters<maplibregl.GeoJSONSource['setData']>[0];
const setSource = (map: maplibregl.Map, id: string, data: SourceData) => (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(data);

const LOCATE_PATHS = '<line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/>';
const iconSvg = (inner: string) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const LOCATE_SVG = iconSvg(`${LOCATE_PATHS}<circle cx="12" cy="12" r="3" fill="currentColor"/>`);
const LOCATE_OFF_SVG = iconSvg(`${LOCATE_PATHS}<line x1="3" x2="21" y1="3" y2="21"/>`);

/** «Seguirme» as a button of the map's own corner, under the zoom: it sits where «Mi ubicación» sits on other maps. */
class FollowControl implements maplibregl.IControl {
  private box: HTMLDivElement | null = null;
  private button: HTMLButtonElement | null = null;
  constructor(private readonly onTap: () => void) {}
  onAdd(): HTMLElement {
    this.box = document.createElement('div');
    this.box.className = 'maplibregl-ctrl maplibregl-ctrl-group';
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.dataset.testid = 'mapa-seguirme';
    this.button.className = 'work-map-follow';
    this.button.addEventListener('click', this.onTap);
    this.box.appendChild(this.button);
    this.show('off', false);
    return this.box;
  }
  onRemove(): void {
    this.button?.removeEventListener('click', this.onTap);
    this.box?.remove();
  }
  show(mode: FollowMode, denied: boolean): void {
    if (!this.button) return;
    const label = mode === 'follow' ? 'Dejar de seguirme' : 'Seguirme';
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
    this.button.setAttribute('aria-pressed', String(mode !== 'off'));
    this.button.dataset.mode = denied ? 'denied' : mode;
    // The crosshair of «Mi ubicación» (José 30/12: the arrow read as a pointer or «compartir»).
    this.button.innerHTML = denied ? LOCATE_OFF_SVG : LOCATE_SVG;
  }
}

const headingOf = (coords: GeolocationCoordinates, from: WorkMapPoint | null, to: WorkMapPoint): number | null => {
  if (coords.heading !== null && !Number.isNaN(coords.heading) && coords.speed !== null && coords.speed > MOVING_MPS) return coords.heading;
  return from ? courseBetween(from, to) : null;
};

type Watched = { fix: Fix | null; denied: boolean; /** No reading after `GPS_WAIT_MS`. */ slow: boolean; /** The device's location is off. */ off: boolean };
const NOTHING: Watched = { fix: null, denied: false, slow: false, off: false };
/** A network reading of the last few minutes is still where she stands, give or take its ±N m. */
const COARSE_OPTIONS: PositionOptions = { enableHighAccuracy: false, maximumAge: 300_000, timeout: 10_000 };

/**
 * Every reading while she follows and the page is visible; nothing with the tab hidden or the map closed. Like the APK
 * (José 31/12, indoors it waited forever): after 15 s with no reading it says so, asks the network for a coarse fix
 * and offers «Reintentar»; with the location off it says so at once.
 */
export function useWatchedFix(on: boolean): Watched & { retry: () => void } {
  const [state, setState] = useState<Watched>(NOTHING);
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  const [round, setRound] = useState(0);
  const anchor = useRef<{ point: WorkMapPoint; heading: number | null } | null>(null);
  useEffect(() => {
    const changed = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', changed);
    return () => document.removeEventListener('visibilitychange', changed);
  }, []);
  useEffect(() => {
    if (!on) {
      anchor.current = null;
      setState((before) => (before === NOTHING ? before : NOTHING));
      return undefined;
    }
    if (!visible || !navigator.geolocation) return undefined;
    // Settled: a GPS reading came, or the permission is denied; no wait and no coarse reading then.
    let settled = false;
    const id = navigator.geolocation.watchPosition((position) => {
      settled = true;
      const point = { lat: position.coords.latitude, lng: position.coords.longitude };
      const before = anchor.current;
      const heading = headingOf(position.coords, before?.point ?? null, point);
      if (heading !== null || !before) anchor.current = { point, heading: heading ?? before?.heading ?? null };
      setState({ fix: { point, accuracyM: position.coords.accuracy ?? null, headingDeg: heading ?? before?.heading ?? null, coarse: false }, denied: false, slow: false, off: false });
    }, (failure) => {
      if (failure.code === failure.PERMISSION_DENIED) {
        settled = true;
        setState({ ...NOTHING, denied: true });
      } else if (failure.code === failure.POSITION_UNAVAILABLE && !settled) setState((before) => ({ ...before, off: true }));
    }, { enableHighAccuracy: true, maximumAge: 2000 });
    const wait = window.setTimeout(() => {
      if (settled) return;
      setState((before) => ({ ...before, slow: true }));
      navigator.geolocation.getCurrentPosition((position) => {
        if (settled) return;
        const point = { lat: position.coords.latitude, lng: position.coords.longitude };
        setState((before) => (before.denied ? before : { ...before, fix: { point, accuracyM: position.coords.accuracy ?? null, headingDeg: null, coarse: true } }));
      }, () => undefined, COARSE_OPTIONS);
    }, GPS_WAIT_MS);
    return () => {
      window.clearTimeout(wait);
      navigator.geolocation.clearWatch(id);
    };
  }, [on, visible, round]);
  const retry = useCallback(() => {
    setState((before) => ({ ...before, slow: false, off: false }));
    setRound((now) => now + 1);
  }, []);
  return { ...state, retry };
}

/** The chip's words: the wait (no permission, location off, no GPS yet) or where she is on the plan. */
function chipTextOf(live: Watched, place: PlanPlace | null): { title: string; detail: string | null; retry: boolean } {
  if (live.denied) return { title: 'Sin permiso de ubicación', detail: 'Actívalo en el navegador para ver dónde estás.', retry: false };
  const waiting = followWaitText({ denied: false, hasFix: Boolean(live.fix), slow: live.slow, off: live.off });
  if (waiting || !live.fix) return waiting ?? { title: 'Buscando tu ubicación…', detail: null, retry: false };
  return { ...planPlaceText(place ?? { kind: 'none' }, live.fix.accuracyM, live.fix.coarse), retry: false };
}

/**
 * «Seguirme» on the web (José 30/12, same as the APK): the dot with its ±N m and heading follows her, the camera stays
 * on her until she drags the map, and a chip says where she is on the tramos. Only on the field map (`streets`).
 */
export function useFieldFollowWeb(map: maplibregl.Map | null, ready: boolean, streets: readonly WorkMapStreet[] | undefined, startFollowing = false): { chip: ReactNode; fix: Fix | null } {
  const enabled = Boolean(streets);
  // «Recorrido» opens already following her (José 30/12).
  const [mode, setMode] = useState<FollowMode>(startFollowing ? 'follow' : 'off');
  const live = useWatchedFix(enabled && mode !== 'off');
  const control = useRef<FollowControl | null>(null);
  // The control comes after the first render: once on the map it shows the mode it was born with («Recorrido» follows).
  const [placed, setPlaced] = useState(false);
  const named = useRef<string | null>(null);
  const firstMove = useRef(true);
  useEffect(() => {
    if (!map || !ready || !enabled) return undefined;
    const added = new FollowControl(() => {
      firstMove.current = true;
      setMode((now) => followAfter(now, 'tap'));
    });
    map.addControl(added, 'bottom-right');
    control.current = added;
    setPlaced(true);
    // Only her own drag lets go: the camera's own moves have no original event.
    const letGo = (event: { originalEvent?: unknown }) => {
      if (event.originalEvent) setMode((now) => followAfter(now, 'pan'));
    };
    map.on('dragstart', letGo);
    return () => {
      map.off('dragstart', letGo);
      map.removeControl(added);
      control.current = null;
      setPlaced(false);
    };
  }, [map, ready, enabled]);
  useEffect(() => {
    control.current?.show(mode, live.denied);
  }, [mode, live.denied, placed]);
  const fix = enabled && mode !== 'off' ? live.fix : null;
  useEffect(() => {
    if (!map || !ready || !enabled) return;
    setSource(map, ACCURACY, accuracyRingCollection(fix?.point ?? null, fix?.accuracyM));
    setSource(map, HEADING, headingConeCollection(fix?.point ?? null, fix?.headingDeg));
    if (fix) setSource(map, ME, myLocationCollection(fix.point));
  }, [map, ready, enabled, fix]);
  useEffect(() => {
    if (!map || mode !== 'follow' || !fix) return;
    map.easeTo({ center: [fix.point.lng, fix.point.lat], ...(firstMove.current ? { zoom: FOLLOW_ZOOM } : {}), duration: firstMove.current ? 600 : 400 });
    firstMove.current = false;
  }, [map, mode, fix]);
  const place = useMemo(() => (fix && streets ? placeOnPlan(streets, fix.point, named.current) : null), [fix, streets]);
  useEffect(() => {
    named.current = place && place.kind !== 'none' ? place.streetId : null;
  }, [place]);
  if (!enabled || mode === 'off') return { chip: null, fix: null };
  const text = chipTextOf(live, place);
  const chip = (
    <div data-testid="mapa-donde-estoy" className={`pointer-events-none w-fit max-w-full rounded-xl border bg-surface px-3 py-2 shadow-md ${place?.kind === 'far' || text.retry ? 'border-error/40' : 'border-primary/30'}`}>
      <p data-testid="mapa-donde-titulo" className="text-[15px] font-bold text-on-surface">{text.title}</p>
      {text.detail ? <p data-testid="mapa-donde-detalle" className="mt-0.5 text-[12px] text-on-surface-variant">{text.detail}</p> : null}
      {text.retry ? (
        <button type="button" data-testid="mapa-gps-reintentar" onClick={live.retry} className="pointer-events-auto mt-2 min-h-11 rounded-lg bg-primary px-4 text-[14px] font-semibold text-on-primary">
          Reintentar
        </button>
      ) : null}
    </div>
  );
  return { chip, fix };
}

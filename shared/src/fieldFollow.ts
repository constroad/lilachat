import { haversineMeters, projectToLine } from '@constroad/shared/obra';
import { stationLabel, type WorkMapPoint, type WorkMapStreet } from './workMap.js';
import { tramoOffsetsOf } from './workMapTramos.js';

/**
 * Where the engineer is on the plan while she walks the road (José 30/12: like Google Earth, walking, with no signal).
 * Her GPS is projected on each tramo's axis (`projectToLine`, haversine along the trace) and
 * read with the stations the map paints: a tramo that goes on from the previous one's end carries its chained station
 * (`workMapTramos`). PURE: the APK and the web draw the result; nothing here reads a sensor.
 */
export type PlanPlace =
  | { kind: 'none' }
  | {
      kind: 'on';
      streetId: string;
      name: string;
      /** The station as the road reads it («1+326»), chained like the map's labels. */
      stationM: number;
      /** Metres from this tramo's own start. */
      alongM: number;
      offAxisM: number;
      /** The other tramo on the same ground (COPSAC: Tramo 3 and Tramo 4 share 92 m). */
      also?: { streetId: string; name: string; stationM: number };
    }
  | { kind: 'far'; streetId: string; name: string; offAxisM: number };

/** Past this many metres off every axis she is not on the work (a road of 6 m plus a phone's ±10 m and the shoulder). */
export const ON_PLAN_MAX_M = 30;
/** The tramo already named stays while another is less than this much nearer: the chip does not flicker on an overlap. */
export const KEEP_TRAMO_MARGIN_M = 3;
/** Another tramo this close to the nearest one is the same ground: the chip names both. */
const OVERLAP_MARGIN_M = 10;
/** A fix worse than this cannot tell the axis from the shoulder: the chip says so. */
export const POOR_FIX_M = 30;

type Candidate = { street: WorkMapStreet; alongM: number; offAxisM: number };

function candidatesOf(streets: readonly WorkMapStreet[], point: WorkMapPoint): Candidate[] {
  return streets.flatMap((street) => {
    const projected = projectToLine(street.line, point);
    return projected ? [{ street, alongM: projected.measureM, offAxisM: projected.distanceM }] : [];
  }).sort((left, right) => left.offAxisM - right.offAxisM);
}

/** The nearest tramo, unless the one named before is still on the ground and nearly as near. */
function chosenOf(candidates: Candidate[], previousId?: string | null): Candidate | undefined {
  const nearest = candidates[0];
  const previous = previousId ? candidates.find((one) => one.street.id === previousId) : undefined;
  if (nearest && previous && previous.offAxisM <= ON_PLAN_MAX_M && previous.offAxisM <= nearest.offAxisM + KEEP_TRAMO_MARGIN_M) return previous;
  return nearest;
}

/** Where `point` falls on the work's tramos; `previousId` is the tramo the chip named on the last fix. */
export function placeOnPlan(streets: readonly WorkMapStreet[], point: WorkMapPoint, previousId?: string | null): PlanPlace {
  const drawn = streets.filter((street) => street.line.length >= 2);
  const candidates = candidatesOf(drawn, point);
  const chosen = chosenOf(candidates, previousId);
  if (!chosen) return { kind: 'none' };
  const { street } = chosen;
  if (chosen.offAxisM > ON_PLAN_MAX_M) return { kind: 'far', streetId: street.id, name: street.name, offAxisM: chosen.offAxisM };
  const offsets = tramoOffsetsOf(drawn);
  const stationOf = (one: Candidate) => (offsets.get(one.street.id) ?? 0) + one.alongM;
  const other = candidates.find((one) => one.street.id !== street.id && one.offAxisM <= ON_PLAN_MAX_M && one.offAxisM <= chosen.offAxisM + OVERLAP_MARGIN_M);
  return {
    kind: 'on',
    streetId: street.id,
    name: street.name,
    stationM: stationOf(chosen),
    alongM: chosen.alongM,
    offAxisM: chosen.offAxisM,
    ...(other ? { also: { streetId: other.street.id, name: other.street.name, stationM: stationOf(other) } } : {}),
  };
}

const decimal = (value: number) => value.toFixed(1).replace('.', ',');
/** «340 m», or «1,8 km» past a thousand metres. */
const distanceLabel = (meters: number) => (meters >= 1000 ? `${decimal(meters / 1000)} km` : `${Math.round(meters)} m`);
const accuracyLabel = (accuracyM: number | null | undefined, coarse = false) => {
  if (accuracyM === null || accuracyM === undefined || !Number.isFinite(accuracyM)) return null;
  const rounded = Math.round(accuracyM);
  if (coarse) return `Aproximada, sin GPS: ±${rounded} m`;
  return accuracyM > POOR_FIX_M ? `GPS impreciso ±${rounded} m` : `GPS ±${rounded} m`;
};
const axisLabel = (offAxisM: number) => (Math.round(offAxisM) === 0 ? 'sobre el eje' : `a ${Math.round(offAxisM)} m del eje`);
const joined = (parts: Array<string | null>) => parts.filter((part): part is string => Boolean(part)).join(' · ') || null;

/** The chip over the map: «Tramo 3 · 1+326 · a 2 m del eje», and under it the metres into the tramo and the GPS. */
export function planPlaceText(place: PlanPlace, accuracyM: number | null | undefined, /** From the network, not the GPS (José 31/12, indoors). */ coarse = false): { title: string; detail: string | null } {
  const gps = accuracyLabel(accuracyM, coarse);
  if (place.kind === 'none') return { title: 'Sin tramos dibujados', detail: gps };
  if (place.kind === 'far') return { title: 'Fuera de los tramos', detail: joined([`A ${distanceLabel(place.offAxisM)} de ${place.name}`, gps]) };
  const also = place.also ? `también ${place.also.name} · ${stationLabel(place.also.stationM)}` : null;
  return {
    title: `${place.name} · ${stationLabel(place.stationM)} · ${axisLabel(place.offAxisM)}`,
    detail: joined([`${Math.round(place.alongM)} m desde el inicio del tramo`, also, gps]),
  };
}

const METERS_PER_DEG_LAT = 111_195;
/** Under this a step is GPS noise: it has no direction. */
const MIN_COURSE_STEP_M = 3;

/** The direction she walks from one fix to the next, in degrees from north; null while she stands still. */
export function courseBetween(from: WorkMapPoint, to: WorkMapPoint): number | null {
  if (haversineMeters(from, to) < MIN_COURSE_STEP_M) return null;
  const east = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  const north = to.lat - from.lat;
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}

/** A point `meters` away along `bearing` (degrees from north), flat at street scale. */
function offset(from: WorkMapPoint, meters: number, bearing: number): [number, number] {
  const radians = (bearing * Math.PI) / 180;
  const north = Math.cos(radians) * meters;
  const east = Math.sin(radians) * meters;
  return [from.lng + east / (METERS_PER_DEG_LAT * Math.cos((from.lat * Math.PI) / 180)), from.lat + north / METERS_PER_DEG_LAT];
}

type PolygonCollection = { type: 'FeatureCollection'; features: Array<{ type: 'Feature'; properties: Record<string, never>; geometry: { type: 'Polygon'; coordinates: Array<Array<[number, number]>> } }> };
const polygonCollection = (ring: Array<[number, number]> | null): PolygonCollection => ({
  type: 'FeatureCollection',
  features: ring ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }] : [],
});

const RING_STEPS = 48;
/** The «±N m» of the fix as a circle on the ground, so it grows and shrinks with the zoom like the map. */
export function accuracyRingCollection(point: WorkMapPoint | null, accuracyM: number | null | undefined): PolygonCollection {
  if (!point || !accuracyM || !Number.isFinite(accuracyM) || accuracyM <= 0) return polygonCollection(null);
  const ring = Array.from({ length: RING_STEPS }, (_, step) => offset(point, accuracyM, (step * 360) / RING_STEPS));
  return polygonCollection([...ring, ring[0]!]);
}

/** The heading beam: 14 m ahead of the dot, 60° wide, like a navigation app. */
const CONE_M = 14;
const CONE_HALF_DEG = 30;
const CONE_STEPS = 8;
export function headingConeCollection(point: WorkMapPoint | null, headingDeg: number | null | undefined): PolygonCollection {
  if (!point || headingDeg === null || headingDeg === undefined || !Number.isFinite(headingDeg)) return polygonCollection(null);
  const apex: [number, number] = [point.lng, point.lat];
  const arc = Array.from({ length: CONE_STEPS + 1 }, (_, step) => offset(point, CONE_M, headingDeg - CONE_HALF_DEG + (step * 2 * CONE_HALF_DEG) / CONE_STEPS));
  return polygonCollection([apex, ...arc, apex]);
}

/** The ring and beam paint, in the dot's blue (`myLocationDot`): MapLibre paints literals, the same on the web and the APK. */
export const MY_ACCURACY_FILL_PAINT = { 'fill-color': 'hsl(221, 83%, 53%)', 'fill-opacity': 0.12, 'fill-outline-color': 'hsl(221, 83%, 53%)' } as const;
export const MY_HEADING_FILL_PAINT = { 'fill-color': 'hsl(221, 83%, 53%)', 'fill-opacity': 0.35 } as const;

/**
 * «Seguirme»: `follow` keeps the camera on her; panning the map lets go (`loose`) with the dot still live; a tap on
 * the button follows again, and a tap while following turns it off. Nothing runs once the map closes (`stop`).
 */
export type FollowMode = 'off' | 'follow' | 'loose';
export type FollowEvent = 'tap' | 'pan' | 'stop';
export function followAfter(mode: FollowMode, event: FollowEvent): FollowMode {
  if (event === 'stop') return 'off';
  if (event === 'pan') return mode === 'follow' ? 'loose' : mode;
  return mode === 'follow' ? 'off' : 'follow';
}

/**
 * Indoors the GPS may never answer (José 31/12: «Buscando tu ubicación…» for ever, «no hay ni un reintentar»). After
 * this long with no fix the chip says why and offers «Reintentar», the phone asks the network for a coarse reading,
 * and the wait is reported to LilaStore once.
 */
export const GPS_WAIT_MS = 15_000;

/** The chip while there is no fix; null once there is one. */
export function followWaitText(state: { denied: boolean; hasFix: boolean; slow: boolean; /** The phone's location is off. */ off?: boolean }): { title: string; detail: string | null; retry: boolean } | null {
  if (state.denied) return { title: 'Sin permiso de ubicación', detail: 'Actívalo en los ajustes del teléfono para ver dónde estás.', retry: false };
  if (state.hasFix) return null;
  if (state.off) return { title: 'Ubicación apagada', detail: 'Actívala en el teléfono y toca «Reintentar».', retry: true };
  if (!state.slow) return { title: 'Buscando tu ubicación…', detail: null, retry: false };
  return { title: 'Sin señal de GPS', detail: 'Bajo techo el GPS no llega: sal a cielo abierto y toca «Reintentar».', retry: true };
}

export const gpsTimeoutMessage = (wait: { waitedMs: number; permission: string; accuracy: string }): string =>
  `gps_timeout: sin lectura del GPS en ${Math.round(wait.waitedMs / 1000)} s · permiso ${wait.permission} · precisión ${wait.accuracy}`;

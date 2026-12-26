import { sliceLine, stationLabel, type WorkMap, type WorkMapLine, type WorkMapStreet } from './workMap.js';
import { tramoOffsetsOf } from './workMapTramos.js';

/**
 * The stations written on the road (audit 08/11 item 10; designs o-01, o-14, o-15): «0+000», one
 * every hundred metres, and the end. A mark too close to the end gives way to it, so the labels
 * never sit on top of each other. PURE: the web and the APK paint them as a text layer.
 */
export type StationMark = { streetId: string; label: string; lat: number; lng: number };

export const STATION_STEP_M = 100;
/** Under this gap a hundred mark and the end would overlap on the map. */
const MIN_GAP_M = 30;

/** «0+000» at the start (its chained station), every hundred metres and the end; an end too close to a mark wins. */
function marksOfStreet(street: WorkMapStreet, offsetM = 0): StationMark[] {
  if (street.line.length < 2) return [];
  const end = Math.round(offsetM + street.lengthM);
  const start = Math.round(offsetM);
  const stations: number[] = [start];
  for (let meters = (Math.floor(start / STATION_STEP_M) + 1) * STATION_STEP_M; meters < end; meters += STATION_STEP_M) {
    if (end - meters >= MIN_GAP_M && meters - start >= MIN_GAP_M) stations.push(meters);
  }
  if (end > start) stations.push(end);
  return stations.flatMap((meters) => {
    const along = meters - start;
    const point = along === 0 ? street.line[0] : sliceLine(street.line, 0, along).at(-1);
    return point ? [{ streetId: street.id, label: stationLabel(meters), lat: point.lat, lng: point.lng }] : [];
  });
}

export const stationMarksOf = (streets: WorkMapStreet[]): StationMark[] => streets.flatMap((street) => marksOfStreet(street));

export const stationMarkCollection = (marks: StationMark[]) => ({
  type: 'FeatureCollection' as const,
  features: marks.map((mark) => ({ type: 'Feature' as const, properties: { label: mark.label }, geometry: { type: 'Point' as const, coordinates: [mark.lng, mark.lat] as [number, number] } })),
});

/**
 * How a station reads on the map, the same on the web and the APK; MapLibre paints hex, not tokens.
 * The dot is a glyph of the same symbol as «0+100» (APK 01/12: a circle layer has no collision box and sat
 * on the street label). The station layers go under the street names, so a name is placed first and a
 * station that would touch it is left out, dot and all.
 */
export const STATION_DOT_GLYPH = '\u25CF';
const STATION_LINE_HEIGHT = 1.2;
export const STATION_TEXT_LAYOUT = { 'text-field': ['format', STATION_DOT_GLYPH, {}, '\n', {}, ['get', 'label'], {}], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-line-height': STATION_LINE_HEIGHT, 'text-offset': [0, STATION_LINE_HEIGHT / 2], 'text-anchor': 'center', 'text-allow-overlap': false };
export const STATION_TEXT_PAINT = { 'text-color': '#334155', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 };

/**
 * The marks of the streets the view shows (a stage or work filter hides the others). A tramo that goes on from the
 * previous one's end carries its chained stations (José 26/12, `workMapTramos`): «0+702», «0+800»…
 */
export function visibleStationMarks(streets: WorkMapStreet[], shownIds: string[]): StationMark[] {
  const offsets = tramoOffsetsOf(streets);
  return streets.filter((street) => shownIds.includes(street.id)).flatMap((street) => marksOfStreet(street, offsets.get(street.id) ?? 0));
}

/** The part of a street no stretch covers: faint, so the street reads whole without counting as pending. */
export const BARE_COLOR = '#cbd5e1';

function gapsOf(street: WorkMapStreet, covered: Array<[number, number]>): Array<[number, number]> {
  const gaps: Array<[number, number]> = [];
  let at = 0;
  for (const [from, to] of [...covered].sort((left, right) => left[0] - right[0])) {
    if (from > at + 1) gaps.push([at, from]);
    at = Math.max(at, to);
  }
  if (street.lengthM > at + 1) gaps.push([at, street.lengthM]);
  return gaps;
}

/** Only streets with stretches: one without any is already drawn whole as pending. */
export function bareLinesOf(map: Pick<WorkMap, 'streets' | 'scopes'>): WorkMapLine[] {
  return map.streets.flatMap((street) => {
    const covered = map.scopes.filter((scope) => scope.streetId === street.id).map((scope): [number, number] => [scope.fromM, scope.toM]);
    if (!covered.length) return [];
    return gapsOf(street, covered).flatMap(([fromM, toM]) => {
      const coordinates = sliceLine(street.line, fromM, toM).map((point): [number, number] => [point.lng, point.lat]);
      return coordinates.length >= 2 ? [{ streetId: street.id, color: BARE_COLOR, coordinates, fromM, toM }] : [];
    });
  });
}

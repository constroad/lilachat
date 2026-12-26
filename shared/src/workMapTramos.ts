import { haversineMeters, lengthOfLine, pointAtMeasure } from '@constroad/shared/obra';
import { metersLabel, stationLabel, type WorkMapPoint, type WorkMapStreet } from './workMap.js';
import type { StationMark } from './workMapStations.js';
import type { MapFrame } from './workStreetPick.js';
import { MAP_INK, MAP_WHITE } from './workStreetLabels.js';

/**
 * Where each tramo of the work starts and ends (José 26/12: tramo 1 and tramo 2 were drawn, but not where they begin
 * or end; designs pm-04 and pm-05). The stations are the haversine length along each line, chained: a tramo that
 * starts within 15 m of the previous one's end goes on from its station; one that starts elsewhere has its own
 * 0+000, like a separate street. PURE: the web and the APK paint the result as map layers.
 */
export type TramoSpan = { streetId: string; number: number; badge: string; name: string; fromM: number; toM: number; lengthM: number; /** It starts where the previous tramo ends. */ continues: boolean };
export type TramoPoint = { kind: 'start' | 'end'; streetId: string; badge: string; lat: number; lng: number; /** Its place is also the other tramo's end or start. */ shared: boolean };
/** Which corner or side of the label touches its end: MapLibre's `text-anchor`. */
export type TramoAnchor = 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type TramoLabel = { streetId: string; text: string; lat: number; lng: number; anchor: TramoAnchor; /** It names a joint: it wins a crowded place. */ joint: boolean };
export type TramoCap = { streetId: string; coordinates: [[number, number], [number, number]] };
export type TramoEnds = { points: TramoPoint[]; labels: TramoLabel[]; caps: TramoCap[] };
export type TramoFocus = { line: Array<[number, number]>; stations: StationMark[]; frame: MapFrame };

/** Two ends this close are one place on the ground (a hand-drawn joint is never exact). */
export const TRAMO_JOIN_M = 15;
/** The picked tramo's stations, every 200 m (pm-05). */
export const TRAMO_STEP_M = 200;
/** Half the cap across the line at each end. */
const CAP_HALF_M = 12;
/** A station closer than this to an end would crowd its marker and label (review of the phone captures, 26/12). */
const STATION_MIN_GAP_M = 120;
/** Below this a point is on the middle line of the tramos' box. */
const SAME_DEG = 1e-7;
const TRAMO_NAME = /^\s*tramo\s*(\d+)\s*$/i;
const METERS_PER_DEG_LAT = 111_195;

const tramoNumberOf = (name: string): number | undefined => {
  const found = TRAMO_NAME.exec(name);
  return found ? Number(found[1]) : undefined;
};

/** Streets all named «Tramo N» go by N; otherwise in Portal's order. */
function orderedStreets(streets: readonly WorkMapStreet[]): WorkMapStreet[] {
  const numbered = streets.every((one) => tramoNumberOf(one.name) !== undefined);
  return numbered ? [...streets].sort((left, right) => tramoNumberOf(left.name)! - tramoNumberOf(right.name)!) : [...streets];
}

/** Portal's own length (the same haversine engine), so an end reads like the line's «(702 m)»; the line's when it sends none. */
const lengthOf = (street: WorkMapStreet): number => (street.line.length < 2 ? 0 : street.lengthM > 0 ? street.lengthM : lengthOfLine(street.line));

const touches = (end: WorkMapPoint | undefined, start: WorkMapPoint | undefined): boolean => Boolean(end && start && haversineMeters(end, start) <= TRAMO_JOIN_M);

/** Each tramo with its stations, in order. */
export function tramoSpansOf(streets: readonly WorkMapStreet[]): TramoSpan[] {
  const spans: TramoSpan[] = [];
  let previous: WorkMapStreet | undefined;
  for (const [index, street] of orderedStreets(streets).entries()) {
    const lengthM = lengthOf(street);
    const last = spans.at(-1);
    const continues = Boolean(last && previous && previous.line.length >= 2 && touches(previous.line.at(-1), street.line[0]));
    const fromM = continues && last ? last.toM : 0;
    spans.push({ streetId: street.id, number: index + 1, badge: `T${index + 1}`, name: street.name, fromM, toM: fromM + lengthM, lengthM, continues });
    previous = street;
  }
  return spans;
}

/** The station chain's offset of each street: where its own metre 0 falls (the road's stations, `workMapStations`). */
export const tramoOffsetsOf = (streets: readonly WorkMapStreet[]): Map<string, number> => new Map(tramoSpansOf(streets).map((span) => [span.streetId, span.fromM]));

/** Metres east and north between two points, flat at street scale. */
function flatDelta(from: WorkMapPoint, to: WorkMapPoint): [number, number] {
  const metersPerDegLng = METERS_PER_DEG_LAT * Math.cos((from.lat * Math.PI) / 180);
  return [(to.lng - from.lng) * metersPerDegLng, (to.lat - from.lat) * METERS_PER_DEG_LAT];
}

/** A short line across the street at `at`, perpendicular to the direction `from → to`. */
function capAt(at: WorkMapPoint, from: WorkMapPoint, to: WorkMapPoint): TramoCap['coordinates'] | null {
  const [east, north] = flatDelta(from, to);
  const length = Math.hypot(east, north);
  if (!length) return null;
  const [crossEast, crossNorth] = [(-north / length) * CAP_HALF_M, (east / length) * CAP_HALF_M];
  const metersPerDegLng = METERS_PER_DEG_LAT * Math.cos((at.lat * Math.PI) / 180);
  const shift = (sign: number): [number, number] => [at.lng + (sign * crossEast) / metersPerDegLng, at.lat + (sign * crossNorth) / METERS_PER_DEG_LAT];
  return [shift(1), shift(-1)];
}

/**
 * The ends a tramo shows: its start, unless the previous tramo's end already marks that joint (one marker there), and
 * its end with its cap only when it has a length.
 */
function endsOfTramo(street: WorkMapStreet, span: TramoSpan, sharedStart: boolean, sharedEnd: boolean): TramoEnds {
  const [first, second] = street.line;
  const point = (kind: TramoPoint['kind'], at: WorkMapPoint, shared: boolean): TramoPoint => ({ kind, streetId: span.streetId, badge: span.badge, lat: at.lat, lng: at.lng, shared });
  if (!first) return { points: [], labels: [], caps: [] };
  if (!second) return { points: [point('start', first, false)], labels: [], caps: [] };
  const last = street.line.at(-1)!;
  const startCap = sharedStart ? null : capAt(first, first, second);
  const caps = [startCap, capAt(last, street.line.at(-2)!, last)].flatMap((coordinates) => (coordinates ? [{ streetId: span.streetId, coordinates }] : []));
  const start = sharedStart ? [] : [point('start', first, false)];
  return { points: [...start, point('end', last, sharedEnd)], labels: [], caps };
}

/** The box around the shown tramos: labels lean toward its middle, so they stay over the work and not past its edge. */
function boxOf(streets: readonly WorkMapStreet[]): MapFrame {
  const points = streets.flatMap((one) => one.line);
  const lngs = points.map((point) => point.lng);
  const lats = points.map((point) => point.lat);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

/**
 * Where a label sits off its end, `inward` being the line's next point: off an east-west road, above or below it
 * (toward the middle of the box) stretching along the road; off a north-south road, beside it (toward the middle).
 */
export function labelAnchorOf(at: WorkMapPoint, inward: WorkMapPoint | undefined, box: MapFrame): TramoAnchor {
  if (!inward) return 'left';
  const [east, north] = flatDelta(at, inward);
  const [[west, south], [eastEdge, northEdge]] = box;
  if (Math.abs(north) > Math.abs(east)) return at.lng > (west + eastEdge) / 2 + SAME_DEG ? 'right' : 'left';
  const vertical = at.lat > (south + northEdge) / 2 + SAME_DEG ? 'top' : 'bottom';
  return east >= 0 ? `${vertical}-left` : `${vertical}-right`;
}

type EndsStep = { street: WorkMapStreet; span: TramoSpan; next?: TramoSpan; shown: (id: string) => boolean; box: MapFrame };

/** The labels of one tramo: its start unless the previous shown tramo already named it, and its end (shared or not). */
function labelsOfTramo({ street, span, next, shown, box }: EndsStep, joinedBefore: boolean): TramoLabel[] {
  const [first, second] = street.line;
  const last = street.line.length >= 2 ? street.line.at(-1) : undefined;
  const label = (text: string, at: WorkMapPoint, inward: WorkMapPoint | undefined, joint = false): TramoLabel => ({ streetId: span.streetId, text, lat: at.lat, lng: at.lng, anchor: labelAnchorOf(at, inward, box), joint });
  const start = first && !joinedBefore ? [label(`Inicio ${span.badge} · ${stationLabel(span.fromM)}`, first, second)] : [];
  const joinsNext = Boolean(next?.continues && shown(next.streetId));
  const endText = joinsNext && next ? `Fin ${span.badge} · Inicio ${next.badge} · ${stationLabel(span.toM)}` : `Fin ${span.badge} · ${stationLabel(span.toM)}`;
  return [...start, ...(last ? [label(endText, last, street.line.at(-2), joinsNext)] : [])];
}

/** The start, end, caps and labels of the shown tramos (all, without a list); a joint is labelled once. */
export function tramoEndsOf(streets: readonly WorkMapStreet[], spans: readonly TramoSpan[], shownIds?: readonly string[]): TramoEnds {
  const byId = new Map(streets.map((one) => [one.id, one]));
  const shown = (id: string) => !shownIds || shownIds.includes(id);
  const ends: TramoEnds = { points: [], labels: [], caps: [] };
  const box = boxOf(streets.filter((one) => shown(one.id)));
  spans.forEach((span, index) => {
    const street = byId.get(span.streetId);
    if (!street || !shown(span.streetId)) return;
    const previous = spans[index - 1];
    const next = spans[index + 1];
    const joinedBefore = Boolean(span.continues && previous && shown(previous.streetId));
    const own = endsOfTramo(street, span, joinedBefore, Boolean(next?.continues && shown(next.streetId)));
    ends.points.push(...own.points);
    ends.caps.push(...own.caps);
    ends.labels.push(...labelsOfTramo({ street, span, next, shown, box }, joinedBefore));
  });
  return ends;
}

type TramoFeatureProps = { kind: 'cap' | 'start' | 'end' | 'label'; shared?: boolean; label?: string; anchor?: TramoAnchor; /** Placement order: a joint's label first. */ rank?: number };
type TramoFeature = { type: 'Feature'; properties: TramoFeatureProps; geometry: { type: 'Point'; coordinates: [number, number] } | { type: 'LineString'; coordinates: Array<[number, number]> } };

/** One source for the four layers: the caps, the circles, the squares and the labels. */
export function tramoEndsCollection(ends: TramoEnds): { type: 'FeatureCollection'; features: TramoFeature[] } {
  const at = (lng: number, lat: number) => ({ type: 'Point' as const, coordinates: [lng, lat] as [number, number] });
  const caps = ends.caps.map((cap): TramoFeature => ({ type: 'Feature', properties: { kind: 'cap' }, geometry: { type: 'LineString', coordinates: cap.coordinates } }));
  const points = ends.points.map((point): TramoFeature => ({ type: 'Feature', properties: { kind: point.kind, shared: point.shared }, geometry: at(point.lng, point.lat) }));
  const labels = ends.labels.map((label): TramoFeature => ({ type: 'Feature', properties: { kind: 'label', label: label.text, anchor: label.anchor, rank: label.joint ? 0 : 1 }, geometry: at(label.lng, label.lat) }));
  return { type: 'FeatureCollection', features: [...caps, ...points, ...labels] };
}

/** «0+702 → 1+613 · 911 m»: the row of a tramo in the sheet (pm-04). */
export const tramoRowLine = (span: TramoSpan): string => `${stationLabel(span.fromM)} → ${stationLabel(span.toM)} · ${metersLabel(span.lengthM)}`;

/** «Tramo 2» when the street is named so; «T2 · Av. El Sol» otherwise, so the row matches the badge on the map. */
export const tramoTitleOf = (span: TramoSpan): string => (tramoNumberOf(span.name) === span.number ? `Tramo ${span.number}` : `${span.badge} · ${span.name}`);

/** A row of «Tramos · N» in the layer's sheet (pm-04): the layer's figures for that street, with its stations. */
export type TramoRow = { streetId: string; title: string; line: string; amount: string; percent: number; percentText: string; span: TramoSpan };
type LayerRowFigures = { streetId: string; amount: string; percent: number; percentText: string };

/** The layer's streets as tramos, in the chain's order; a street the layer does not have is not listed. */
export function tramoRowsOf(spans: readonly TramoSpan[], rows: readonly LayerRowFigures[]): TramoRow[] {
  const figures = new Map(rows.map((row) => [row.streetId, row]));
  return spans.flatMap((span) => {
    const row = figures.get(span.streetId);
    return row ? [{ streetId: span.streetId, title: tramoTitleOf(span), line: tramoRowLine(span), amount: row.amount, percent: row.percent, percentText: row.percentText, span }] : [];
  });
}

/** «Registrar avance en Tramo 2»: the picked tramo's one action (pm-05). */
export const tramoRecordLabel = (row: Pick<TramoRow, 'title'>): string => `Registrar avance en ${row.title}`;

/** The chained stations every `TRAMO_STEP_M` strictly inside the tramo, clear of its two ends. */
function focusStations(street: WorkMapStreet, span: TramoSpan): StationMark[] {
  const stations: StationMark[] = [];
  for (let meters = Math.ceil(span.fromM / TRAMO_STEP_M) * TRAMO_STEP_M; meters < span.toM; meters += TRAMO_STEP_M) {
    if (meters - span.fromM < STATION_MIN_GAP_M || span.toM - meters < STATION_MIN_GAP_M) continue;
    const point = pointAtMeasure(street.line, meters - span.fromM);
    if (point) stations.push({ streetId: street.id, label: stationLabel(meters), lat: point.lat, lng: point.lng });
  }
  return stations;
}

/** The tramo picked in the sheet (pm-05): its line to highlight, its stations every 200 m and the frame to zoom to. */
export function tramoFocusOf(street: WorkMapStreet, span: TramoSpan): TramoFocus {
  const lngs = street.line.map((point) => point.lng);
  const lats = street.line.map((point) => point.lat);
  const frame: MapFrame = [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
  return { line: street.line.map((point): [number, number] => [point.lng, point.lat]), stations: street.line.length >= 2 ? focusStations(street, span) : [], frame };
}

/** What the map draws of the tramos: every shown end, and the picked one's glow, stations and frame. */
export type MapTramos = { ends: TramoEnds; focus: TramoFocus | null };
export type BoardTramos = { map: MapTramos; rows: TramoRow[]; picked: TramoRow | null };

/** The board's tramos in one step (APK and web): a row outside the active layer is never picked. */
export function boardTramosOf(streets: readonly WorkMapStreet[], shownIds: readonly string[], rows: readonly LayerRowFigures[], pickedId: string | null): BoardTramos {
  const spans = tramoSpansOf(streets);
  const tramoRows = tramoRowsOf(spans, rows);
  const picked = tramoRows.find((row) => row.streetId === pickedId) ?? null;
  const street = picked ? streets.find((one) => one.id === picked.streetId) : undefined;
  const focus = street && picked ? tramoFocusOf(street, picked.span) : null;
  return { map: { ends: tramoEndsOf(streets, spans, shownIds), focus }, rows: tramoRows, picked };
}

/**
 * How the ends read on the map, the same on the web and the APK; MapLibre paints colours, not tokens, so they are the
 * map's own ink and white (`workStreetLabels`). The start is a ringed circle; the end, the font's «■» (the style's
 * glyphs carry it) drawn twice, ink and then white inside. A joint is one marker: the square with an ink dot inside.
 * The squares hide a lower label that would sit on them; each label goes on the side its end chose.
 */
const TRAMO_FONT = ['Noto Sans Bold'];
const OUTER_SIZE = 34;
const INNER_SIZE = 20;
const isShared = ['==', ['get', 'shared'], true];
const glyphLayout = (size: number) => ({ 'text-field': '\u25A0', 'text-font': TRAMO_FONT, 'text-size': size, 'text-allow-overlap': true, 'text-ignore-placement': false });
/** How far off its end each label sits, in ems, by its anchor. */
const LABEL_OFFSETS: Record<TramoAnchor, [number, number]> = { left: [1.2, 0], right: [-1.2, 0], 'top-left': [0.5, 0.9], 'top-right': [-0.5, 0.9], 'bottom-left': [0.5, -0.9], 'bottom-right': [-0.5, -0.9] };
const labelOffset = ['match', ['get', 'anchor'], ...Object.entries(LABEL_OFFSETS).flatMap(([anchor, offset]) => [anchor, ['literal', offset]]), ['literal', [0, 0]]];
export const TRAMO_CAP_FILTER = ['==', ['get', 'kind'], 'cap'];
export const TRAMO_START_FILTER = ['==', ['get', 'kind'], 'start'];
/** The dot inside a joint's square. */
export const TRAMO_JOINT_FILTER = ['all', ['==', ['get', 'kind'], 'end'], isShared];
export const TRAMO_END_FILTER = ['==', ['get', 'kind'], 'end'];
export const TRAMO_LABEL_FILTER = ['==', ['get', 'kind'], 'label'];
export const TRAMO_CAP_PAINT = { 'line-color': MAP_WHITE, 'line-width': 4 } as const;
export const TRAMO_CAP_LAYOUT = { 'line-cap': 'round' } as const;
export const TRAMO_START_PAINT = { 'circle-radius': 6, 'circle-color': MAP_WHITE, 'circle-stroke-color': MAP_INK, 'circle-stroke-width': 3 } as const;
export const TRAMO_JOINT_PAINT = { 'circle-radius': 3.5, 'circle-color': MAP_INK } as const;
/** Ink first, white inside: `[outer, inner]` of the end's square. */
export const TRAMO_END_LAYOUTS = [glyphLayout(OUTER_SIZE), glyphLayout(INNER_SIZE)] as const;
export const TRAMO_GLYPH_PAINTS = [{ 'text-color': MAP_INK }, { 'text-color': MAP_WHITE }] as const;
export const TRAMO_LABEL_LAYOUT = { 'text-field': ['get', 'label'], 'text-font': TRAMO_FONT, 'text-size': 12, 'symbol-sort-key': ['get', 'rank'], 'text-anchor': ['get', 'anchor'], 'text-offset': labelOffset, 'text-justify': 'auto', 'text-max-width': 14, 'text-allow-overlap': false, 'text-padding': 2 };
export const TRAMO_LABEL_PAINT = { 'text-color': MAP_WHITE, 'text-halo-color': MAP_INK, 'text-halo-width': 2.5 } as const;
/** The picked tramo, highlighted under the done line (pm-05). */
export const TRAMO_FOCUS_PAINT = { 'line-color': MAP_WHITE, 'line-opacity': 0.35, 'line-width': 18 } as const;

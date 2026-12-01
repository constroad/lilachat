import { lengthOfLine, pointAtMeasure, projectToLine, sliceLine } from '@constroad/shared/obra';
import { workMapCollection, type WorkMapLine, type WorkMapPoint } from './workMap.js';
import { metersPerPixel } from './workLineWidth.js';
import { labelFitsAt, labelWidthPx, STREET_LABEL_ZOOMS, streetLabelSizeAt, streetLabelVariants } from './workStreetLabels.js';

/**
 * Where each street name goes, so none hides another (APK 01/12: «Jr. Lima» crossed «Jr. Los Pinos» at
 * both middles and MapLibre dropped the second name; «Jr. Los Naranjos» touched the end of «Jr. Comercio»).
 * For every zoom, in MapLibre's order (worked streets before the area's muted ones), each street takes the
 * longest text that fits and stays clear of the names already placed: at the middle of the line, or else
 * at the middle of the longest piece between its crossings. The names source gets one feature per line
 * used, with the text of each zoom on the one it sits on. PURE: the web and the APK paint what this returns.
 */

/** Half the height of a label, in ems, and the room MapLibre keeps around it (`text-padding`, px). */
const LABEL_HALF_HEIGHT_EM = 0.6;
const LABEL_PADDING_PX = 2;
/** Pieces shorter than this between two crossings hold no name. */
const MIN_PIECE_M = 1;
const MIN_SAMPLE_M = 1;

type Placed = { points: WorkMapPoint[]; radiusM: number };
type Candidate = { points: WorkMapPoint[]; lengthM: number };

const pointsOf = (line: WorkMapLine): WorkMapPoint[] => line.coordinates.map(([lng, lat]) => ({ lat, lng }));
const coordinatesOf = (points: readonly WorkMapPoint[]): Array<[number, number]> => points.map((point) => [point.lng, point.lat]);

/**
 * The stretch a label claims at the middle of `candidate`, and how far its letters reach from it. The stretch
 * runs one reach past each end of the text: MapLibre Native's collision does (node harness 01/12, the APK's
 * style and streets: «JR. LOS NARANJOS (373 m)» dropped for a «JR. COMERCIO» ending where they cross, both
 * shown by gl-js on the web; with the text alone, or overlap allowed, it was there).
 */
function placedOn(candidate: Candidate, text: string, zoom: number): Placed {
  const meters = metersPerPixel(zoom, candidate.points[0]?.lat ?? 0);
  const radiusM = (streetLabelSizeAt(zoom + 1) * LABEL_HALF_HEIGHT_EM + LABEL_PADDING_PX) * meters;
  const half = Math.min(candidate.lengthM, labelWidthPx(text, zoom) * meters) / 2 + radiusM;
  const middle = candidate.lengthM / 2;
  return { points: sliceLine(candidate.points, Math.max(0, middle - half), Math.min(candidate.lengthM, middle + half)), radiusM };
}

/** The shortest distance from the points sampled along `line` (every `stepM`) to `other`. */
function sampledGapM(line: WorkMapPoint[], other: WorkMapPoint[], stepM: number): number {
  const lengthM = lengthOfLine(line);
  let gap = Infinity;
  for (let measure = 0; measure <= lengthM + stepM / 2; measure += stepM) {
    const point = pointAtMeasure(line, Math.min(measure, lengthM));
    const foot = point ? projectToLine(other, point) : null;
    if (foot) gap = Math.min(gap, foot.distanceM);
  }
  return gap;
}

/** Two labels touch when their stretches come closer than their letters reach. */
function touches(one: Placed, other: Placed): boolean {
  if (one.points.length < 2 || other.points.length < 2) return false;
  const reach = one.radiusM + other.radiusM;
  const stepM = Math.max(MIN_SAMPLE_M, Math.min(one.radiusM, other.radiusM) / 2);
  return Math.min(sampledGapM(one.points, other.points, stepM), sampledGapM(other.points, one.points, stepM)) < reach;
}

type Plane = { x: number; y: number };
const DEGREES = Math.PI / 180;
const onPlane = (point: WorkMapPoint, latitude: number): Plane => ({ x: point.lng * Math.cos(latitude * DEGREES), y: point.lat });

/** Where segment a→b crosses c→d, as a share of a→b; null when they do not cross. */
function crossingShare(a: Plane, b: Plane, c: Plane, d: Plane): number | null {
  const denominator = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (denominator === 0) return null;
  const share = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / denominator;
  const other = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / denominator;
  return share >= 0 && share <= 1 && other >= 0 && other <= 1 ? share : null;
}

/** The measures along `line` where it crosses `other`. */
function crossingsOf(line: WorkMapPoint[], other: WorkMapPoint[]): number[] {
  const latitude = line[0]?.lat ?? 0;
  const measures: number[] = [];
  let walked = 0;
  for (let index = 0; index + 1 < line.length; index += 1) {
    const [from, to] = [line[index]!, line[index + 1]!];
    const segmentM = lengthOfLine([from, to]);
    for (let next = 0; next + 1 < other.length; next += 1) {
      const share = crossingShare(onPlane(from, latitude), onPlane(to, latitude), onPlane(other[next]!, latitude), onPlane(other[next + 1]!, latitude));
      if (share !== null) measures.push(walked + share * segmentM);
    }
    walked += segmentM;
  }
  return measures;
}

/** The whole line first, then its pieces between crossings with the other named lines, longest first. */
function candidatesOf(line: WorkMapPoint[], others: WorkMapPoint[][]): Candidate[] {
  const lengthM = lengthOfLine(line);
  const cuts = [0, ...others.flatMap((other) => crossingsOf(line, other)).sort((one, two) => one - two), lengthM];
  const pieces = cuts.slice(1).map((to, index) => [cuts[index]!, to] as const).filter(([from, to]) => to - from >= MIN_PIECE_M && to - from < lengthM);
  const sorted = pieces.sort(([fromA, toA], [fromB, toB]) => toB - fromB - (toA - fromA));
  return [{ points: line, lengthM }, ...sorted.map(([from, to]) => ({ points: sliceLine(line, from, to), lengthM: to - from }))];
}

type Choice = { candidate: number; text: string };

/** One street at one zoom: the longest text, on the whole line or a piece, that fits and touches nothing placed. */
function choose(candidates: Candidate[], variants: string[], zoom: number, placed: Placed[]): Picked | null {
  for (const text of variants) {
    for (const [index, candidate] of candidates.entries()) {
      if (!labelFitsAt(text, candidate.lengthM, candidate.points[0]?.lat ?? 0, zoom)) continue;
      const spot = placedOn(candidate, text, zoom);
      if (!placed.some((other) => touches(spot, other))) return { choice: { candidate: index, text }, spot };
    }
  }
  return null;
}

type Picked = { choice: Choice; spot: Placed };
type Street = { candidates: Candidate[]; variants: string[] };

/** One zoom, the streets in `order`: each takes the longest text and spot that touch nothing placed before it. */
function placeInOrder(streets: Street[], order: number[], zoom: number): Map<number, Picked> {
  const placed: Placed[] = [];
  const picks = new Map<number, Picked>();
  for (const index of order) {
    const picked = choose(streets[index]!.candidates, streets[index]!.variants, zoom, placed);
    if (!picked) continue;
    placed.push(picked.spot);
    picks.set(index, picked);
  }
  return picks;
}

/** A street with a text that fits somewhere at `zoom`: only a crossing name can have left it out. */
const fitsAlone = (street: Street, zoom: number): boolean => choose(street.candidates, street.variants, zoom, []) !== null;

/**
 * One zoom: MapLibre's order first (worked streets before the area's). A street left out that would fit alone
 * goes first and the rest are placed again; kept only when no street loses its name (APK 01/12: the selected
 * «Jr. Lima» took its middle over «Jr. Los Pinos», which had no other spot; Lima has many).
 */
function placeZoom(streets: Street[], zoom: number): Map<number, Picked> {
  let order = streets.map((_, index) => index);
  let picks = placeInOrder(streets, order, zoom);
  for (const missing of order.filter((index) => !picks.has(index) && fitsAlone(streets[index]!, zoom))) {
    const retryOrder = [missing, ...order.filter((index) => index !== missing)];
    const retry = placeInOrder(streets, retryOrder, zoom);
    if (retry.has(missing) && [...picks.keys()].every((index) => retry.has(index))) [order, picks] = [retryOrder, retry];
  }
  return picks;
}

/** The names source: each named line, on the whole line or a piece, with the text each zoom shows there. */
export function streetNameCollection(lines: WorkMapLine[]) {
  const named = lines.filter((line) => line.label && streetLabelVariants(line.label).length);
  const ordered = [...named.filter((line) => line.tone !== 'area'), ...named.filter((line) => line.tone === 'area')];
  const shapes = ordered.map(pointsOf);
  const streets: Street[] = shapes.map((shape, index) => ({ candidates: candidatesOf(shape, shapes.filter((_, other) => other !== index)), variants: streetLabelVariants(ordered[index]!.label!) }));
  const chosen = ordered.map(() => new Map<number, Map<number, string>>());
  for (const zoom of STREET_LABEL_ZOOMS) {
    for (const [index, { choice }] of placeZoom(streets, zoom)) {
      const byZoom = chosen[index]!.get(choice.candidate) ?? new Map<number, string>();
      chosen[index]!.set(choice.candidate, byZoom.set(zoom, choice.text));
    }
  }
  const features = ordered.flatMap((line, index) => [...chosen[index]!.entries()].map(([candidate, byZoom]) => {
    const [feature] = workMapCollection([{ ...line, coordinates: coordinatesOf(streets[index]!.candidates[candidate]!.points) }]).features;
    const texts = Object.fromEntries(STREET_LABEL_ZOOMS.map((zoom) => [`label${zoom}`, byZoom.get(zoom) ?? '']));
    return { ...feature!, properties: { ...feature!.properties, ...texts } };
  }));
  return { type: 'FeatureCollection' as const, features };
}

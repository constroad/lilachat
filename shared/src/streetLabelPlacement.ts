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

/** The stretch the text covers at the middle of `candidate`, and how far its letters reach from it. */
function placedOn(candidate: Candidate, text: string, zoom: number): Placed {
  const meters = metersPerPixel(zoom, candidate.points[0]?.lat ?? 0);
  const half = Math.min(candidate.lengthM, labelWidthPx(text, zoom) * meters) / 2;
  const middle = candidate.lengthM / 2;
  return { points: sliceLine(candidate.points, middle - half, middle + half), radiusM: (streetLabelSizeAt(zoom + 1) * LABEL_HALF_HEIGHT_EM + LABEL_PADDING_PX) * meters };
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
function choose(candidates: Candidate[], variants: string[], zoom: number, placed: Placed[]): { choice: Choice; spot: Placed } | null {
  for (const text of variants) {
    for (const [index, candidate] of candidates.entries()) {
      if (!labelFitsAt(text, candidate.lengthM, candidate.points[0]?.lat ?? 0, zoom)) continue;
      const spot = placedOn(candidate, text, zoom);
      if (!placed.some((other) => touches(spot, other))) return { choice: { candidate: index, text }, spot };
    }
  }
  return null;
}

/** The names source: each named line, on the whole line or a piece, with the text each zoom shows there. */
export function streetNameCollection(lines: WorkMapLine[]) {
  const named = lines.filter((line) => line.label && streetLabelVariants(line.label).length);
  const ordered = [...named.filter((line) => line.tone !== 'area'), ...named.filter((line) => line.tone === 'area')];
  const shapes = ordered.map(pointsOf);
  const candidates = shapes.map((shape, index) => candidatesOf(shape, shapes.filter((_, other) => other !== index)));
  const chosen = ordered.map(() => new Map<number, Map<number, string>>());
  for (const zoom of STREET_LABEL_ZOOMS) {
    const placed: Placed[] = [];
    ordered.forEach((line, index) => {
      const picked = choose(candidates[index]!, streetLabelVariants(line.label!), zoom, placed);
      if (!picked) return;
      placed.push(picked.spot);
      const byZoom = chosen[index]!.get(picked.choice.candidate) ?? new Map<number, string>();
      chosen[index]!.set(picked.choice.candidate, byZoom.set(zoom, picked.choice.text));
    });
  }
  const features = ordered.flatMap((line, index) => [...chosen[index]!.entries()].map(([candidate, byZoom]) => {
    const [feature] = workMapCollection([{ ...line, coordinates: coordinatesOf(candidates[index]![candidate]!.points) }]).features;
    const texts = Object.fromEntries(STREET_LABEL_ZOOMS.map((zoom) => [`label${zoom}`, byZoom.get(zoom) ?? '']));
    return { ...feature!, properties: { ...feature!.properties, ...texts } };
  }));
  return { type: 'FeatureCollection' as const, features };
}

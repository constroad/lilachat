import { lengthOfLine, projectToLine } from '@constroad/shared/obra';
import type { WorkMapPoint } from './workMap.js';

/**
 * A street picked from the base map can come back folded over itself (device check of OTA ea097d78,
 * José 01/12): the tile pieces of a road overlap, one is joined reversed at a shared end, and the line
 * runs from the middle to one end and back to the other. The number then sat a third of the way along,
 * the length counted the street and a half, and the label found no straight run to sit on.
 * Here the line is cut where it turns back on itself, the longest run is kept, and what the other runs
 * add beyond it is joined at its nearest end. PURE.
 */

/** A turn sharper than this is the line going back over itself, not a bend of the street. */
const REVERSAL_DEG = 150;
/** A point this close to the kept run is already drawn by it (half a lane plus the tile's rounding). */
const COVERED_M = 15;
const DEGREES = 180 / Math.PI;

const headingOf = (from: WorkMapPoint, to: WorkMapPoint): number =>
  Math.atan2(to.lat - from.lat, (to.lng - from.lng) * Math.cos(from.lat / DEGREES)) * DEGREES;

const turnAt = (before: WorkMapPoint, at: WorkMapPoint, after: WorkMapPoint): number => {
  const turn = Math.abs(headingOf(at, after) - headingOf(before, at)) % 360;
  return turn > 180 ? 360 - turn : turn;
};

/** The runs of the line between its reversals, each sharing its turning point with the next. */
function runsOf(points: readonly WorkMapPoint[]): WorkMapPoint[][] {
  const runs: WorkMapPoint[][] = [[points[0]!]];
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index]!;
    runs.at(-1)!.push(point);
    const next = points[index + 1];
    if (next && turnAt(points[index - 1]!, point, next) > REVERSAL_DEG) runs.push([point]);
  }
  return runs;
}

/** The part of `run` the kept line does not draw yet, joined at whichever end of the line it is nearer to. */
function joinUncovered(line: WorkMapPoint[], run: readonly WorkMapPoint[]): WorkMapPoint[] {
  const loose = run.filter((point) => (projectToLine(line, point)?.distanceM ?? Infinity) > COVERED_M);
  if (!loose.length) return line;
  const head = line[0]!;
  const tail = line.at(-1)!;
  const nearTail = Math.min(lengthOfLine([tail, loose[0]!]), lengthOfLine([tail, loose.at(-1)!]));
  const nearHead = Math.min(lengthOfLine([head, loose[0]!]), lengthOfLine([head, loose.at(-1)!]));
  if (nearTail <= nearHead) {
    const ordered = lengthOfLine([tail, loose[0]!]) <= lengthOfLine([tail, loose.at(-1)!]) ? loose : [...loose].reverse();
    return [...line, ...ordered];
  }
  const ordered = lengthOfLine([head, loose.at(-1)!]) <= lengthOfLine([head, loose[0]!]) ? loose : [...loose].reverse();
  return [...ordered, ...line];
}

/** The line without its folds; a line that only bends comes back as it was. */
export function unfoldLine(points: readonly WorkMapPoint[]): WorkMapPoint[] {
  if (points.length < 3) return [...points];
  const runs = runsOf(points).filter((run) => run.length >= 2);
  if (runs.length <= 1) return [...points];
  const longest = runs.reduce((best, run) => (lengthOfLine(run) > lengthOfLine(best) ? run : best));
  return runs.filter((run) => run !== longest).reduce(joinUncovered, [...longest]);
}

/** A jog shorter than this (two OSM ways meeting a few metres apart) is not a bend a label must follow. */
const LABEL_JOG_M = 8;

/**
 * The line a street label sits on: unfolded and without its few-metre jogs. A short line has one label
 * spot, its middle; a 3 m jog there turned the text more than the label allows and it was dropped
 * (web harness 01/12, Jr. Paraíso at zoom 16: no label at 30 degrees, label at 80). PURE.
 */
export function labelLineOf(points: readonly WorkMapPoint[]): WorkMapPoint[] {
  const unfolded = unfoldLine(points);
  if (unfolded.length < 3) return unfolded;
  const kept = [unfolded[0]!];
  for (const point of unfolded.slice(1, -1)) if (lengthOfLine([kept.at(-1)!, point]) >= LABEL_JOG_M) kept.push(point);
  const last = unfolded.at(-1)!;
  if (kept.length > 1 && lengthOfLine([kept.at(-1)!, last]) < LABEL_JOG_M) kept.pop();
  return longestStraightRun([...kept, last]);
}

/** A turn sharper than this inside a label breaks MapLibre's angle limit (30 degrees) and drops it. */
const LABEL_TURN_DEG = 25;

/**
 * The longest run of the line with no sharp turn (APK 01/12: a street saved folded at a softer angle, or
 * an L-shaped one, had its sharp turn at the middle where the label goes, and had no name).
 */
function longestStraightRun(points: WorkMapPoint[]): WorkMapPoint[] {
  const runs: WorkMapPoint[][] = [[points[0]!]];
  points.slice(1).forEach((point, index) => {
    runs.at(-1)!.push(point);
    const next = points[index + 2];
    if (next && turnAt(points[index]!, point, next) > LABEL_TURN_DEG) runs.push([point]);
  });
  return runs.reduce((best, run) => (lengthOfLine(run) > lengthOfLine(best) ? run : best));
}

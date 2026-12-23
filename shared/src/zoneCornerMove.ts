/**
 * Moving a corner on the zone's photo (José 23/12: «¿cómo edito los puntos que ya había marcado?»).
 * The floor is a plane, so the photo and the floor are tied by one homography: the AR's own corners
 * (where each sat on the photo, and where it is on the floor) fix it. A corner dragged on the photo
 * lands on the floor through that map, and the meters follow.
 */
import type { LayerPoint } from './zonePhotoLayer.js';

type FloorXZ = { x: number; z: number };
type FloorPoint = { x: number; y: number; z: number; floorY?: number };
/** Row-major 3×3, photo fractions → floor x, z (homogeneous); `sign` is w's sign in front of the camera. */
export type FloorMap = { h: readonly number[]; sign: number };

const EPSILON = 1e-12;

/** Gaussian elimination with partial pivoting; null when the system has no single answer. */
function solve(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const a = matrix.map((row, i) => [...row, rhs[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
    if (Math.abs(a[pivot]![col]!) < EPSILON) return null;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const k = a[row]![col]! / a[col]![col]!;
      for (let c = col; c <= n; c++) a[row]![c]! -= k * a[col]![c]!;
    }
  }
  return a.map((row, i) => row[n]! / row[i]!);
}

/** Least squares: the normal equations of rows · unknowns = values. */
function leastSquares(rows: number[][], values: number[]): number[] | null {
  const size = rows[0]!.length;
  const normal = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => rows.reduce((sum, row) => sum + row[i]! * row[j]!, 0)));
  const right = Array.from({ length: size }, (_, i) => rows.reduce((sum, row, k) => sum + row[i]! * values[k]!, 0));
  return solve(normal, right);
}

/** Three corners fix an affine map; four or more, the plane's homography (fit by least squares past four). */
function homographyOf(photo: readonly LayerPoint[], floor: readonly FloorXZ[]): number[] | null {
  if (photo.length === 3) {
    const rows = photo.flatMap((p) => [[p.x, p.y, 1, 0, 0, 0], [0, 0, 0, p.x, p.y, 1]]);
    const affine = leastSquares(rows, floor.flatMap((f) => [f.x, f.z]));
    return affine ? [...affine, 0, 0, 1] : null;
  }
  const rows = photo.flatMap((p, i) => {
    const f = floor[i]!;
    return [[p.x, p.y, 1, 0, 0, 0, -f.x * p.x, -f.x * p.y], [0, 0, 0, p.x, p.y, 1, -f.z * p.x, -f.z * p.y]];
  });
  const h = leastSquares(rows, floor.flatMap((f) => [f.x, f.z]));
  return h ? [...h, 1] : null;
}

const project = (h: readonly number[], p: LayerPoint) => {
  const w = h[6]! * p.x + h[7]! * p.y + h[8]!;
  return { w, x: (h[0]! * p.x + h[1]! * p.y + h[2]!) / w, z: (h[3]! * p.x + h[4]! * p.y + h[5]!) / w };
};

/** The photo → floor map of a zone, from its corners on the photo (fractions) and on the floor; null if they do not fix one. */
export function floorMapOf(photo: readonly LayerPoint[], points: readonly FloorPoint[]): FloorMap | null {
  if (photo.length < 3 || photo.length !== points.length) return null;
  const h = homographyOf(photo, points.map((p) => ({ x: p.x, z: p.z })));
  if (!h) return null;
  const ws = photo.map((p) => project(h, p).w);
  const sign = Math.sign(ws[0]!);
  // Every corner must be in front of the camera, and the map must give them back.
  if (!sign || ws.some((w) => Math.sign(w) !== sign)) return null;
  const fits = photo.every((p, i) => {
    const at = project(h, p);
    return Math.hypot(at.x - points[i]!.x, at.z - points[i]!.z) < 0.05;
  });
  return fits ? { h, sign } : null;
}

/** Where a point of the photo lies on the floor; null past the horizon. */
export function floorPointAt(map: FloorMap, photo: LayerPoint): FloorXZ | null {
  const at = project(map.h, photo);
  if (Math.sign(at.w) !== map.sign || Math.abs(at.w) < 1e-9) return null;
  return { x: at.x, z: at.z };
}

type Zone = { map: FloorMap; points: readonly FloorPoint[]; corners: readonly LayerPoint[] };

/** The zone with one corner dragged to `to` on the photo: it keeps its height on the floor; null off the photo. */
export function movedZoneCorner(zone: Zone, index: number, to: LayerPoint): { points: FloorPoint[]; corners: LayerPoint[] } | null {
  if (to.x < 0 || to.x > 1 || to.y < 0 || to.y > 1 || !zone.points[index]) return null;
  const floor = floorPointAt(zone.map, to);
  if (!floor) return null;
  const points = zone.points.map((p, i) => (i === index ? { ...p, x: floor.x, z: floor.z } : p));
  const corners = zone.corners.map((p, i) => (i === index ? { x: to.x, y: to.y } : p));
  return { points, corners };
}

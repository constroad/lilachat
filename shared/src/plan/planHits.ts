import type { PlanBox, PlanHit } from './planModel.js';
import type { PlanPoint } from './planCamera.js';

/**
 * What the finger touched, and where a measure snaps (José 29/12). Both look in a uniform grid over the plan, so a
 * tap reads a few cells and never walks 50 000 records. PURE.
 */
export type PlanGrid = { x0: number; y0: number; cell: number; columns: number; rows: number; cells: Map<number, number[]>; wide: number[] };

/** About this many cells on the plan's longer side. */
const GRID_CELLS = 128;
/** A record over this many cells is checked on every tap instead of being copied into all of them. */
const WIDE_CELLS = 64;
/** A hit whose box covers this share of the plan or more is only picked near its edges: a sheet's frame, a border. */
const FRAME_SHARE = 0.25;

function emptyGrid(bounds: PlanBox): PlanGrid {
  const side = Math.max(1, bounds[2] - bounds[0], bounds[3] - bounds[1]);
  const cell = Math.max(1, Math.ceil(side / GRID_CELLS));
  const columns = Math.max(1, Math.ceil((bounds[2] - bounds[0] + 1) / cell));
  const rows = Math.max(1, Math.ceil((bounds[3] - bounds[1] + 1) / cell));
  return { x0: bounds[0], y0: bounds[1], cell, columns, rows, cells: new Map(), wide: [] };
}

const clampIndex = (value: number, count: number) => Math.min(count - 1, Math.max(0, value));
const columnOf = (grid: PlanGrid, x: number) => clampIndex(Math.floor((x - grid.x0) / grid.cell), grid.columns);
const rowOf = (grid: PlanGrid, y: number) => clampIndex(Math.floor((y - grid.y0) / grid.cell), grid.rows);

function addTo(grid: PlanGrid, box: PlanBox, index: number): void {
  const [c0, c1, r0, r1] = [columnOf(grid, box[0]), columnOf(grid, box[2]), rowOf(grid, box[1]), rowOf(grid, box[3])];
  if ((c1 - c0 + 1) * (r1 - r0 + 1) > WIDE_CELLS) return void grid.wide.push(index);
  for (let row = r0; row <= r1; row += 1) {
    for (let column = c0; column <= c1; column += 1) {
      const key = row * grid.columns + column;
      const list = grid.cells.get(key);
      if (list) list.push(index);
      else grid.cells.set(key, [index]);
    }
  }
}

/** The grid of the hits' boxes over `bounds`. */
export function buildHitGrid(hits: readonly PlanHit[], bounds: PlanBox): PlanGrid {
  const grid = emptyGrid(bounds);
  hits.forEach((hit, index) => addTo(grid, hit.b, index));
  return grid;
}

/** The indexes whose cells touch the square of `radius` around a point, without repeats. */
export function nearIndexes(grid: PlanGrid, x: number, y: number, radius: number): number[] {
  const seen = new Set<number>(grid.wide);
  for (let row = rowOf(grid, y - radius); row <= rowOf(grid, y + radius); row += 1) {
    for (let column = columnOf(grid, x - radius); column <= columnOf(grid, x + radius); column += 1) {
      for (const index of grid.cells.get(row * grid.columns + column) ?? []) seen.add(index);
    }
  }
  return [...seen];
}

function distanceToSegment(x: number, y: number, segment: PlanBox): number {
  const [x1, y1, x2, y2] = segment;
  const length = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  const t = length ? Math.min(1, Math.max(0, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / length)) : 0;
  return Math.hypot(x - (x1 + t * (x2 - x1)), y - (y1 + t * (y2 - y1)));
}

const inside = (box: PlanBox, x: number, y: number, margin: number) => x >= box[0] - margin && x <= box[2] + margin && y >= box[1] - margin && y <= box[3] + margin;
const nearEdge = (box: PlanBox, x: number, y: number, margin: number) => !inside([box[0] + margin, box[1] + margin, box[2] - margin, box[3] - margin], x, y, 0);

/** How good a candidate is (smaller wins), or null when the tap misses it. A line is picked by its stroke. */
function scoreOf(hit: PlanHit, x: number, y: number, tolerance: number, frameArea: number): number | null {
  if (!inside(hit.b, x, y, tolerance)) return null;
  if (hit.s) return distanceToSegment(x, y, hit.s) <= tolerance ? (Math.hypot(hit.s[2] - hit.s[0], hit.s[3] - hit.s[1]) + tolerance) * tolerance : null;
  const area = (hit.b[2] - hit.b[0] + tolerance) * (hit.b[3] - hit.b[1] + tolerance);
  if (area >= frameArea && !nearEdge(hit.b, x, y, tolerance)) return null;
  return area;
}

/** The smallest visible element under the plan point, within `tolerance` plan units; null on empty plan. */
export function pickHit(hits: readonly PlanHit[], grid: PlanGrid, point: PlanPoint, tolerance: number, visible: (layer: number) => boolean, fitArea: number): number | null {
  let best: number | null = null;
  let bestScore = Infinity;
  for (const index of nearIndexes(grid, point[0], point[1], tolerance)) {
    const hit = hits[index];
    if (!hit || !visible(hit.l)) continue;
    const score = scoreOf(hit, point[0], point[1], tolerance, fitArea * FRAME_SHARE);
    if (score !== null && score < bestScore) [best, bestScore] = [index, score];
  }
  return best;
}

/** The grid of snap points (flat `x, y` pairs). */
export function buildSnapGrid(snaps: readonly number[], bounds: PlanBox): PlanGrid {
  const grid = emptyGrid(bounds);
  for (let index = 0; index < snaps.length; index += 2) {
    const x = snaps[index]!;
    const y = snaps[index + 1]!;
    addTo(grid, [x, y, x, y], index / 2);
  }
  return grid;
}

/** The nearest snap point within `radius` of the plan point, or the point itself; `snapped` says which. */
export function snapPoint(snaps: readonly number[], grid: PlanGrid, point: PlanPoint, radius: number): { point: PlanPoint; snapped: boolean } {
  let best: PlanPoint | null = null;
  let bestDistance = radius;
  for (const index of nearIndexes(grid, point[0], point[1], radius)) {
    const x = snaps[index * 2]!;
    const y = snaps[index * 2 + 1]!;
    const distance = Math.hypot(x - point[0], y - point[1]);
    if (distance <= bestDistance) [best, bestDistance] = [[x, y], distance];
  }
  return best ? { point: best, snapped: true } : { point, snapped: false };
}

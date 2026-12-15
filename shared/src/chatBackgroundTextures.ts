import { WALLPAPER_TILE, WALLPAPER_TILE_BODY } from './chatWallpaper.js';

/**
 * The fine textures of the chat backgrounds (`chatBackgrounds.ts`): each one a small SVG tile that the web repeats
 * as `background-image` and the APK as an SVG `<pattern>`, so both draw the same thing. Very low contrast, no
 * drawings (José 15/12: the doodles «break the premium feel»); the doodles stay only as «Dibujos de obra». PURE.
 */
export type TextureKind = 'dots' | 'fine-dots' | 'diagonal' | 'grid' | 'topography' | 'doodles';

export const TOPOGRAPHY_TILE = 240;
/** Marching squares cell: 30 × 30 cells per tile, smooth enough at 1 px and under 24 KB of path. */
const TOPOGRAPHY_CELL = 8;
const TOPOGRAPHY_LEVELS = [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75] as const;
const TAU = Math.PI * 2;
const DOODLE_STROKE = 1.6;

const TILE_SIZE: Record<TextureKind, number> = { dots: 20, 'fine-dots': 12, diagonal: 14, grid: 24, topography: TOPOGRAPHY_TILE, doodles: WALLPAPER_TILE };

export const textureTileSize = (kind: TextureKind): number => TILE_SIZE[kind];

type Point = { x: number; y: number };

/** A smooth height map whose frequencies are whole turns of the tile: it repeats without a seam. */
function terrainHeight(x: number, y: number): number {
  const u = (TAU * x) / TOPOGRAPHY_TILE;
  const v = (TAU * y) / TOPOGRAPHY_TILE;
  return 0.5 * Math.sin(u) * Math.cos(v) + 0.3 * Math.sin(u + 2 * v + 1.3) + 0.25 * Math.cos(2 * u - v + 0.7);
}

/** Where one level crosses each edge of a cell (top, right, bottom, left), in order. */
function levelCrossings(corners: readonly Point[], heights: readonly number[], level: number): Point[] {
  const crossings: Point[] = [];
  for (let edge = 0; edge < 4; edge++) {
    const next = (edge + 1) % 4;
    const [from, to] = [heights[edge]!, heights[next]!];
    if (from >= level === to >= level) continue;
    const share = (level - from) / (to - from);
    const [a, b] = [corners[edge]!, corners[next]!];
    crossings.push({ x: a.x + share * (b.x - a.x), y: a.y + share * (b.y - a.y) });
  }
  return crossings;
}

const segment = (from: Point, to: Point) => `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`;

/** The contour lines of one cell at every level: two crossings make a line, four (a saddle) make two. */
function cellContours(column: number, row: number): string {
  const [x, y, size] = [column * TOPOGRAPHY_CELL, row * TOPOGRAPHY_CELL, TOPOGRAPHY_CELL];
  const corners = [{ x, y }, { x: x + size, y }, { x: x + size, y: y + size }, { x, y: y + size }];
  const heights = corners.map((corner) => terrainHeight(corner.x, corner.y));
  let path = '';
  for (const level of TOPOGRAPHY_LEVELS) {
    const crossings = levelCrossings(corners, heights, level);
    for (let index = 0; index + 1 < crossings.length; index += 2) path += segment(crossings[index]!, crossings[index + 1]!);
  }
  return path;
}

let topographyCache: string | null = null;

/** The contour lines of the «Topográfico» tile, computed once. */
export function topographyPath(): string {
  if (topographyCache !== null) return topographyCache;
  const cells = TOPOGRAPHY_TILE / TOPOGRAPHY_CELL;
  let path = '';
  for (let row = 0; row < cells; row++) for (let column = 0; column < cells; column++) path += cellContours(column, row);
  topographyCache = path;
  return path;
}

/** The inside of one tile of a texture, inked in `ink` at `opacity`. */
export function textureTileBody(kind: TextureKind, ink: string, opacity: number): string {
  const stroke = (width: number) => `fill="none" stroke="${ink}" stroke-opacity="${opacity}" stroke-width="${width}"`;
  switch (kind) {
    case 'dots':
      return `<circle cx="10" cy="10" r="1.1" fill="${ink}" fill-opacity="${opacity}"/>`;
    case 'fine-dots':
      return `<circle cx="6" cy="6" r="0.8" fill="${ink}" fill-opacity="${opacity}"/>`;
    case 'diagonal':
      return `<path d="M-1 1L1 -1M0 14L14 0M13 15L15 13" ${stroke(1)}/>`;
    case 'grid':
      return `<path d="M0 0.5H24M0.5 0V24" ${stroke(1)}/>`;
    case 'topography':
      return `<path d="${topographyPath()}" ${stroke(1)} stroke-linecap="round"/>`;
    case 'doodles':
      return `<g ${stroke(DOODLE_STROKE)} stroke-linecap="round" stroke-linejoin="round">${WALLPAPER_TILE_BODY}</g>`;
  }
}

/** One tile as an SVG document, for the web's repeated `background-image`. */
export function textureTileSvg(kind: TextureKind, ink: string, opacity: number): string {
  const size = TILE_SIZE[kind];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${textureTileBody(kind, ink, opacity)}</svg>`;
}

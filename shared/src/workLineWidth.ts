import { basemapStreetEdgePx, ROAD_WIDTH_BASE, ROAD_WIDTH_STOPS } from './workMapStyle.js';

/**
 * The work's lines as «the street painted» (José 28/11: «no ocupan el ancho de la calle»; 01/12, ma02:
 * 32 px of line over a 28 px street). The eye reads the street the base map DRAWS, not its ground width:
 * the base map holds its roads at their zoom 18 width past 18, while a ground width doubled every zoom
 * and made the line twice the street (emulator, «horrible» next to the prototype). So the line follows
 * the drawn street with its edge, by the design's ratio, on the base map's own zoom curve, scaled by
 * the written width (a 12 m avenue reads wider, a 3 m passage narrower) within bounds.
 * PURE: the web and the APK paint what this returns.
 */

/** A street with no width written: a two-lane urban street. */
export const DEFAULT_STREET_WIDTH_M = 6;
/** Design ma02: the work line is 32 px over a 28 px drawn street. */
export const WORK_LINE_COVER = 32 / 28;
/** How much the written width can widen or narrow the line against the common street. */
const WIDTH_SCALE_MIN = 0.75;
const WIDTH_SCALE_MAX = 1.5;
/** A street already in the area while marking is half as wide as a selected one (José 01/12). */
const AREA_WIDTH_SHARE = 0.5;
/** The light rim of a near-black line (`lineCasingPaint`): its stroke, on each side of the line. */
export const LINE_CASING_WIDTH_PX = 1.5;
export const LINE_CASING_PX = 2 * LINE_CASING_WIDTH_PX;
/** Meters of one screen pixel at zoom 0 on the equator, with MapLibre's 512 px tiles. */
const EQUATOR_METERS_PER_PIXEL = 78271.517;
const DEGREES_TO_RADIANS = Math.PI / 180;
const ZOOM_BASE = 2;

/** Meters covered by one screen pixel at `zoom` and `latitude`. */
export const metersPerPixel = (zoom: number, latitude: number): number =>
  (EQUATOR_METERS_PER_PIXEL * Math.cos(latitude * DEGREES_TO_RADIANS)) / ZOOM_BASE ** zoom;

const widthScale = (widthM: number): number => Math.min(WIDTH_SCALE_MAX, Math.max(WIDTH_SCALE_MIN, widthM / DEFAULT_STREET_WIDTH_M));

/** What one line takes on screen at `zoom`: the covered drawn street times its width scale, never under `minPx`. */
export const workLineWidthPx = (widthM: number, zoom: number, minPx: number): number =>
  Math.max(minPx, basemapStreetEdgePx(zoom) * WORK_LINE_COVER * widthScale(widthM));

/** `line-width` reading each line's `widthM`: the base map's road curve and stops, so it matches between stops too. */
export function streetWidthExpression(minPx: number): unknown[] {
  const scale = ['min', WIDTH_SCALE_MAX, ['max', WIDTH_SCALE_MIN, ['/', ['coalesce', ['get', 'widthM'], DEFAULT_STREET_WIDTH_M], DEFAULT_STREET_WIDTH_M]]];
  const share = ['case', ['==', ['get', 'tone'], 'area'], AREA_WIDTH_SHARE, 1];
  const stops = ROAD_WIDTH_STOPS.flatMap(([zoom]) => [zoom, ['max', minPx, ['*', basemapStreetEdgePx(zoom) * WORK_LINE_COVER, scale, share]]]);
  return ['interpolate', ['exponential', ROAD_WIDTH_BASE], ['zoom'], ...stops];
}

/** The base map's first label layer: our lines go under it, so the street names read on top. */
export const firstSymbolLayerId = (style: { layers: ReadonlyArray<{ id: string; type: string }> }): string | undefined =>
  style.layers.find((layer) => layer.type === 'symbol')?.id;

/**
 * Our lines and fills go under this layer of the work map style: just above the base map's street names,
 * so a name never paints over a work line (José 01/12). The work's own names ride inside its lines.
 */
export const WORK_MAP_LABELS_LAYER = 'park-name';

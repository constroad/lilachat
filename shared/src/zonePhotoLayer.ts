import type { GeoPoint } from './appForms.js';

/**
 * The measures of an IAA zone as a LAYER over its clean photo (José 22/12, Aucallama: the pills
 * covered the pothole). The outline always shows; each side's meters sit OUTSIDE the zone with a
 * leader line back to its side; the figures and the coordinates go in the stamp. «Mostrar medidas»
 * and «Coordenadas» switch them, the same in the photo, the report and the PDF. PURE: the app
 * draws it live, the server burns it, Portal reads it.
 */
export type LayerPoint = { x: number; y: number };
export type LayerRect = { x: number; y: number; width: number; height: number };
/** A pill laid out in pixels: its box, the side's middle it points to, and where the leader meets the box. */
export type PlacedLabel = { text: string; box: LayerRect; anchor: LayerPoint; end: LayerPoint; leader: boolean };
export type ZoneLayerFlags = { showMeasures: boolean; showCoords: boolean };
/** What a zone keeps of its photo: the corners as fractions of the frame, each side's text, the figures and the place. */
export type ZonePhotoLayer = ZoneLayerFlags & { corners: LayerPoint[]; texts: string[]; summary: string; coords: string | null };

export const DEFAULT_LAYER_FLAGS: ZoneLayerFlags = { showMeasures: true, showCoords: true };

/** The pill's text width: Helvetica/Manrope bold digits are about 0.58 em, plus half an em each side. */
const CHAR_EM = 0.58;
const PILL_HEIGHT_EM = 1.7;
const STEP_EM = 0.45;
const MAX_REACH_EM = 14;
const GAP_EM = 0.25;
const EDGE_EM = 0.25;
/** First straight out from the side, then turning each way: the nearest clear place wins. */
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2];
/** A pill this close to its side needs no leader line. */
const LEADER_MIN_EM = 0.6;
const COORD_DECIMALS = 5;
const MAX_CORNERS = 32;

export const pillSize = (text: string, fontPx: number) => ({ width: text.length * fontPx * CHAR_EM + fontPx, height: fontPx * PILL_HEIGHT_EM });

const centroidOf = (points: readonly LayerPoint[]): LayerPoint => ({ x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length });

export function insidePolygon(point: LayerPoint, polygon: readonly LayerPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const turn = (a: LayerPoint, b: LayerPoint, c: LayerPoint) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const crosses = (a: LayerPoint, b: LayerPoint, c: LayerPoint, d: LayerPoint) => (turn(a, b, c) > 0) !== (turn(a, b, d) > 0) && (turn(c, d, a) > 0) !== (turn(c, d, b) > 0);
const cornersOfRect = (r: LayerRect): LayerPoint[] => [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y }, { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }];
export const rectsOverlap = (a: LayerRect, b: LayerRect, gap = 0) => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/** Whether a pill would cover any part of the zone: a corner inside, the zone inside it, or an edge across it. */
export function rectTouchesPolygon(rect: LayerRect, polygon: readonly LayerPoint[]): boolean {
  const box = cornersOfRect(rect);
  if (box.some((p) => insidePolygon(p, polygon)) || insidePolygon({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }, polygon)) return true;
  if (polygon.some((p) => p.x > rect.x && p.x < rect.x + rect.width && p.y > rect.y && p.y < rect.y + rect.height)) return true;
  return polygon.some((a, i) => box.some((c, j) => crosses(a, polygon[(i + 1) % polygon.length]!, c, box[(j + 1) % 4]!)));
}

const clampTo = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

type LayoutInput = { corners: readonly LayerPoint[]; texts: readonly string[]; frame: { width: number; height: number }; fontPx: number; avoid?: readonly LayerRect[] };

/** One side's pill: out along its normal, turning a little each way, until it is clear of everything. */
function placeOne(input: LayoutInput, index: number, placed: readonly PlacedLabel[], center: LayerPoint): PlacedLabel {
  const { corners, frame, fontPx, avoid = [] } = input;
  const from = corners[index]!;
  const to = corners[(index + 1) % corners.length]!;
  const anchor = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  let normal = { x: -(to.y - from.y) / length, y: (to.x - from.x) / length };
  if ((anchor.x - center.x) * normal.x + (anchor.y - center.y) * normal.y < 0) normal = { x: -normal.x, y: -normal.y };
  const text = input.texts[index]!;
  const size = pillSize(text, fontPx);
  const edge = fontPx * EDGE_EM;
  const clear = (box: LayerRect) => box.x >= edge && box.y >= edge && box.x + box.width <= frame.width - edge && box.y + box.height <= frame.height - edge
    && !placed.some((other) => rectsOverlap(other.box, box, fontPx * GAP_EM)) && !avoid.some((keep) => rectsOverlap(keep, box)) && !rectTouchesPolygon(box, corners);
  let chosen: LayerRect | null = null;
  let last: LayerRect = { x: anchor.x, y: anchor.y, ...size };
  for (let reach = fontPx * STEP_EM; reach <= fontPx * MAX_REACH_EM && !chosen; reach += fontPx * STEP_EM) {
    for (const angle of TURNS) {
      const dx = normal.x * Math.cos(angle) - normal.y * Math.sin(angle);
      const dy = normal.x * Math.sin(angle) + normal.y * Math.cos(angle);
      const out = reach + (Math.abs(dx) * size.width) / 2 + (Math.abs(dy) * size.height) / 2;
      last = { x: anchor.x + dx * out - size.width / 2, y: anchor.y + dy * out - size.height / 2, ...size };
      if (clear(last)) { chosen = last; break; }
    }
  }
  const box = chosen ?? { ...last, x: clampTo(last.x, edge, frame.width - size.width - edge), y: clampTo(last.y, edge, frame.height - size.height - edge) };
  const end = { x: clampTo(anchor.x, box.x, box.x + box.width), y: clampTo(anchor.y, box.y, box.y + box.height) };
  return { text, box, anchor, end, leader: Math.hypot(end.x - anchor.x, end.y - anchor.y) > fontPx * LEADER_MIN_EM };
}

/**
 * Each side's pill outside the zone (José 22/12): pushed out along the side's outward normal,
 * turning a little each way, until it covers neither the zone, another pill, nor what `avoid`
 * keeps clear (the stamp, the logo, a button). When nothing is clear it stays at the farthest
 * try, inside the frame. Pixels in, pixels out.
 */
export function layoutZoneLabels(input: LayoutInput): PlacedLabel[] {
  if (input.corners.length < 3 || input.texts.length !== input.corners.length || input.fontPx <= 0) return [];
  const center = centroidOf(input.corners);
  const placed: PlacedLabel[] = [];
  input.corners.forEach((_, index) => placed.push(placeOne(input, index, placed, center)));
  return placed;
}

/** The pixels of a layer's corners on a photo drawn `scale` times its frame, moved by (ox, oy). */
export const layerCornersOn = (corners: readonly LayerPoint[], photo: { width: number; height: number }, at: { scale: number; ox: number; oy: number }): LayerPoint[] => corners.map((c) => ({ x: at.ox + c.x * photo.width * at.scale, y: at.oy + c.y * photo.height * at.scale }));

/** How a photo sits in a box: its scale, and where its top left corner goes. */
export type PhotoFrame = { scale: number; ox: number; oy: number };

/** The zone and its surroundings, filling the box (at most six times the cover scale). */
function zoneCloseUp(corners: readonly LayerPoint[], photo: { width: number; height: number }, box: { width: number; height: number }): PhotoFrame {
  const xs = corners.map((c) => c.x * photo.width);
  const ys = corners.map((c) => c.y * photo.height);
  const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const span = { width: (Math.max(...xs) - Math.min(...xs)) * 2.5 + photo.width * 0.08, height: (Math.max(...ys) - Math.min(...ys)) * 2.5 + photo.height * 0.04 };
  const cover = Math.max(box.width / photo.width, box.height / photo.height);
  const scale = Math.min(Math.max(Math.min(box.width / span.width, box.height / span.height), cover), cover * 6);
  return { scale, ox: clampTo(box.width / 2 - mid.x * scale, box.width - photo.width * scale, 0), oy: clampTo(box.height / 2 - mid.y * scale, box.height - photo.height * scale, 0) };
}

/**
 * How a photo sits in a box: `zoom` 0 shows it whole (contain), 1 fills the box with the zone and
 * its surroundings (José 22/12: «el bache no se ve»). In between eases from one to the other, so a
 * tap can animate it. The zone's corners are fractions of the photo.
 */
export function zoneFrameOf(input: { corners: readonly LayerPoint[]; photo: { width: number; height: number }; box: { width: number; height: number }; zoom: number }): PhotoFrame {
  const { photo, box } = input;
  const zoom = clampTo(input.zoom, 0, 1);
  const whole = Math.min(box.width / photo.width, box.height / photo.height);
  const full = { scale: whole, ox: (box.width - photo.width * whole) / 2, oy: (box.height - photo.height * whole) / 2 };
  if (input.corners.length < 3 || zoom === 0 || photo.width <= 0 || photo.height <= 0) return full;
  const near = zoneCloseUp(input.corners, photo, box);
  const scale = Math.exp(Math.log(whole) * (1 - zoom) + Math.log(near.scale) * zoom);
  const from = { x: (box.width / 2 - full.ox) / whole, y: (box.height / 2 - full.oy) / whole };
  const to = { x: (box.width / 2 - near.ox) / near.scale, y: (box.height / 2 - near.oy) / near.scale };
  const focus = { x: from.x + (to.x - from.x) * zoom, y: from.y + (to.y - from.y) * zoom };
  return { scale, ox: box.width / 2 - focus.x * scale, oy: box.height / 2 - focus.y * scale };
}

const comma = (value: number, decimals: number) => value.toFixed(decimals).replace('.', ',');
const minus = (text: string) => text.replace('-', '−');

/** «−11,56312, −77,17024 · ±4 m» (José 22/12: the coordinates were not on the photo): five decimals, about a meter. */
export function zoneCoordsLine(point: Pick<GeoPoint, 'lat' | 'lng' | 'precision'> | null | undefined): string | null {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
  const precision = Number.isFinite(point.precision) ? ` · ±${Math.max(1, Math.round(point.precision))} m` : '';
  return `${minus(comma(point.lat, COORD_DECIMALS))}, ${minus(comma(point.lng, COORD_DECIMALS))}${precision}`;
}

/** «Área 0,49 m² · Perímetro 3,41 m», with «· 0,025 m³» once there is a thickness. */
export function zoneSummaryLine(figures: { areaM2: number; perimeterM: number | null; volumeM3?: number | null }): string {
  return [`Área ${comma(figures.areaM2, 2)} m²`, ...(figures.perimeterM ? [`Perímetro ${comma(figures.perimeterM, 2)} m`] : []), ...(figures.volumeM3 ? [`${comma(figures.volumeM3, 3)} m³`] : [])].join(' · ');
}

/** Each side's pill text, «1 · 0,62 m», with the length that wins (the tape over the AR). */
export const zoneSideTexts = (meters: readonly number[]): string[] => meters.map((value, index) => `${index + 1} · ${comma(value, 2)} m`);

/** The lines the stamp adds under the place: the coordinates, then the figures, each only while its switch is on. */
export function zoneStampLines(layer: Pick<ZonePhotoLayer, 'summary' | 'coords' | 'showMeasures' | 'showCoords'>): string[] {
  return [...(layer.showCoords && layer.coords ? [layer.coords] : []), ...(layer.showMeasures && layer.summary ? [layer.summary] : [])];
}

/** The corners on the photo as fractions, from the AR's frame in pixels; null unless every corner is on the photo. */
export function layerCornersOf(corners: readonly { x: number; y: number; visible: boolean }[] | undefined, frame: { width: number; height: number } | undefined): LayerPoint[] | null {
  if (!corners || !frame || corners.length < 3 || corners.length > MAX_CORNERS || frame.width <= 0 || frame.height <= 0) return null;
  const round = (value: number) => Math.round(value * 10_000) / 10_000;
  const points = corners.map((c) => ({ x: round(c.x / frame.width), y: round(c.y / frame.height) }));
  return points.every((p, i) => corners[i]!.visible && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) ? points : null;
}

const LAYER_TEXT = /^[\p{L}\p{N} ·,.²³±−-]{1,60}$/u;
const isFraction = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
const isPoint = (value: unknown): value is LayerPoint => isFraction((value as LayerPoint | null)?.x) && isFraction((value as LayerPoint | null)?.y);
const isText = (value: unknown): value is string => typeof value === 'string' && LAYER_TEXT.test(value);

/** Portal's Spanish keys inside `geometria` (`foto`, `mostrarMedidas`, `mostrarCoordenadas`). */
export function zoneLayerFields(layer: ZonePhotoLayer): Record<string, unknown> {
  return {
    foto: { esquinas: layer.corners.map(({ x, y }) => ({ x, y })), rotulos: layer.texts, resumen: layer.summary, ...(layer.coords ? { coordenadas: layer.coords } : {}) },
    mostrarMedidas: layer.showMeasures,
    mostrarCoordenadas: layer.showCoords,
  };
}

type Raw = Record<string, unknown>;
const recordOf = (value: unknown): Raw | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null);

function parsedGeometry(raw: unknown): Raw | null {
  if (typeof raw !== 'string') return recordOf(raw);
  try { return recordOf(JSON.parse(raw)); } catch { return null; }
}

/** The corners and their texts, only when every one is sane and they pair up. */
function saneShape(photo: Raw): { corners: LayerPoint[]; texts: string[] } | null {
  const corners: unknown[] = Array.isArray(photo.esquinas) ? photo.esquinas : [];
  const texts: unknown[] = Array.isArray(photo.rotulos) ? photo.rotulos : [];
  const pairs = corners.length >= 3 && corners.length <= MAX_CORNERS && texts.length === corners.length;
  return pairs && corners.every(isPoint) && texts.every(isText) ? { corners: (corners as LayerPoint[]).map(({ x, y }) => ({ x, y })), texts: texts as string[] } : null;
}

/** Back from `geometria` (a string or parsed): the layer when it is sane, else null (an old zone, a photo without corners). */
export function zoneLayerOf(raw: unknown): ZonePhotoLayer | null {
  const geometry = parsedGeometry(raw);
  const photo = recordOf(geometry?.foto);
  const shape = photo ? saneShape(photo) : null;
  if (!geometry || !photo || !shape) return null;
  return {
    ...shape,
    summary: isText(photo.resumen) ? photo.resumen : '',
    coords: isText(photo.coordenadas) ? photo.coordenadas : null,
    showMeasures: geometry.mostrarMedidas !== false,
    showCoords: geometry.mostrarCoordenadas !== false,
  };
}

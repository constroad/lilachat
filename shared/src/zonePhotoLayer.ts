import type { GeoPoint } from './appForms.js';
import { timemarkLayoutOf, timemarkLogoBoxOf } from './timemarkStamp.js';

/**
 * The measures of an IAA zone as a LAYER over its clean photo (José 22/12, Aucallama: the pills
 * covered the pothole). On the APK's screen the outline always shows and each side's meters sit
 * OUTSIDE the zone with a leader line, with «Mostrar medidas» and «Coordenadas». The uploaded photo
 * carries only the outline and its corners (José 28/12: «solo deja las líneas y vértices»): the rest
 * rides `geometria` as data. PURE: the app draws it live, the server burns the outline, Portal keeps it.
 */
export type LayerPoint = { x: number; y: number };
export type LayerRect = { x: number; y: number; width: number; height: number };
/** A pill laid out in pixels: its box, the side's middle it points to, and where the leader meets the box. */
export type PlacedLabel = { text: string; box: LayerRect; anchor: LayerPoint; end: LayerPoint; leader: boolean };
export type ZoneLayerFlags = { showMeasures: boolean; showCoords: boolean };
/** What a zone keeps of its photo: the corners as fractions of the frame, each side's text, the figures and the place. */
export type ZonePhotoLayer = ZoneLayerFlags & { corners: LayerPoint[]; texts: string[]; summary: string; coords: string | null; /** The photo's width over its height: Portal fits it in a 4:3 card. */ aspect?: number };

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

/** How much of two boxes overlaps, in square pixels. */
const overlapArea = (a: LayerRect, b: LayerRect) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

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
  const inFrame = (box: LayerRect): LayerRect => ({ ...box, x: clampTo(box.x, edge, frame.width - size.width - edge), y: clampTo(box.y, edge, frame.height - size.height - edge) });
  // The figures and the buttons weigh double: a pill over them hides what they say.
  const covered = (box: LayerRect) => placed.reduce((sum, other) => sum + overlapArea(other.box, box), 0) + avoid.reduce((sum, keep) => sum + 2 * overlapArea(keep, box), 0) + (rectTouchesPolygon(box, corners) ? size.width * size.height : 0);
  let chosen: LayerRect | null = null;
  // José 23/12 («que no se superpongan los chips con el resumen»): with no clear place, the one that covers least.
  let least: { box: LayerRect; covered: number } | null = null;
  for (let reach = fontPx * STEP_EM; reach <= fontPx * MAX_REACH_EM && !chosen; reach += fontPx * STEP_EM) {
    for (const angle of TURNS) {
      const dx = normal.x * Math.cos(angle) - normal.y * Math.sin(angle);
      const dy = normal.x * Math.sin(angle) + normal.y * Math.cos(angle);
      const out = reach + (Math.abs(dx) * size.width) / 2 + (Math.abs(dy) * size.height) / 2;
      const tried = { x: anchor.x + dx * out - size.width / 2, y: anchor.y + dy * out - size.height / 2, ...size };
      if (clear(tried)) { chosen = tried; break; }
      const kept = inFrame(tried);
      const cover = covered(kept);
      if (!least || cover < least.covered) least = { box: kept, covered: cover };
    }
  }
  const box = chosen ?? least?.box ?? inFrame({ x: anchor.x, y: anchor.y, ...size });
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

/** The zone's pills a little under the stamp's line: a small pothole must still show between them. */
const BURN_PILL_SHARE = 0.8;
const MIN_PILL_PX = 12;
/** The stamp's lines are this tall in lines of its own size (Timemark: the hour, the date, the place). */
const STAMP_LINE_EM = 1.35;

/**
 * Where each side's pill would sit on the uploaded photo, in the stamp's own type size, clear of the
 * stamp at the bottom left and the logo at the top right: `geometria.foto.rotulos` for Portal. Nobody
 * burns them since José 28/12 («solo deja las líneas y vértices»).
 */
export function zoneBurnLabels(layer: ZonePhotoLayer, frame: { width: number; height: number }): PlacedLabel[] {
  const look = timemarkLayoutOf(frame.width, frame.height);
  const logo = timemarkLogoBoxOf(frame.width, frame.height);
  // The stamp burns only the hour, the date and the place now: the figures and the coordinates go in the panel.
  const stampTop = frame.height - look.margin - look.lineSize * STAMP_LINE_EM - look.lineSize * 0.4 - look.hourSize * 1.1;
  const panel = zonePanelBox(layer, frame);
  const avoid = [
    { x: 0, y: stampTop, width: frame.width * 0.9, height: frame.height - stampTop },
    { x: logo.x - look.margin, y: 0, width: frame.width - logo.x + look.margin, height: logo.y + logo.size + look.margin },
    ...(panel ? [panel] : []),
  ];
  const corners = layerCornersOn(layer.corners, frame, { scale: 1, ox: 0, oy: 0 });
  return layoutZoneLabels({ corners, texts: layer.texts, frame, fontPx: Math.max(MIN_PILL_PX, Math.round(look.lineSize * BURN_PILL_SHARE)), avoid });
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

/** «Área 0,49 m² · Perímetro 3,41 m», with «· Esp. 2 cm · 0,010 m³» once there is a thickness (José 23/12: «no me muestra el m³ ni la altura»). */
export function zoneSummaryLine(figures: { areaM2: number; perimeterM: number | null; volumeM3?: number | null; thicknessCm?: number | null }): string {
  const thickness = figures.thicknessCm && figures.volumeM3 ? [`Esp. ${comma(figures.thicknessCm, 1).replace(/,0$/, '')} cm`, `${comma(figures.volumeM3, 3)} m³`] : figures.volumeM3 ? [`${comma(figures.volumeM3, 3)} m³`] : [];
  return [`Área ${comma(figures.areaM2, 2)} m²`, ...(figures.perimeterM ? [`Perímetro ${comma(figures.perimeterM, 2)} m`] : []), ...thickness].join(' · ');
}

/** Each side's pill text, «1 · 0,62 m», with the length that wins (the tape over the AR). */
export const zoneSideTexts = (meters: readonly number[]): string[] => meters.map((value, index) => `${index + 1} · ${comma(value, 2)} m`);

/**
 * The panel at the photo's top left (José 23/12: «todo ese resumen debería verse en la misma foto»):
 * the figures always, then the coordinates while their switch is on. «Mostrar medidas» only hides the side pills.
 */
export function zoneStampLines(layer: Pick<ZonePhotoLayer, 'summary' | 'coords' | 'showCoords'>): string[] {
  return [...(layer.summary ? [layer.summary] : []), ...(layer.showCoords && layer.coords ? [layer.coords] : [])];
}

/** Portal's panel (23/12): top left, 4 % of the width for its type, at most 78 % wide, padding 0.7 em, rows of 1.25 em. */
const PANEL_FONT_SHARE = 0.04;
const PANEL_WIDTH_SHARE = 0.78;
const PANEL_INSET_SHARE = 0.025;
const PANEL_PAD_EM = 0.7;
const PANEL_ROW_EM = 1.25;
const PANEL_CHAR_EM = 0.56;

/** The panel's box on a photo: its lines wrap at its width, so its height is counted, not guessed. */
export function zonePanelBox(layer: Pick<ZonePhotoLayer, 'summary' | 'coords' | 'showCoords'>, frame: { width: number; height: number }): LayerRect | null {
  const lines = zoneStampLines(layer);
  if (!lines.length) return null;
  const font = frame.width * PANEL_FONT_SHARE;
  const width = frame.width * PANEL_WIDTH_SHARE;
  const perRow = Math.max(8, Math.floor((width - font * PANEL_PAD_EM * 2) / (font * PANEL_CHAR_EM)));
  const rows = lines.reduce((sum, line) => sum + Math.ceil(line.length / perRow), 0);
  const inset = frame.width * PANEL_INSET_SHARE;
  return { x: 0, y: 0, width: inset + width + font * 0.5, height: inset + font * (PANEL_PAD_EM * 2 + rows * PANEL_ROW_EM) + font * 0.5 };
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

const LAYER_DECIMALS = 4;
const fraction = (value: number) => Math.round(Math.min(Math.max(value, 0), 1) * 10 ** LAYER_DECIMALS) / 10 ** LAYER_DECIMALS;
/** Portal's reference frame for the pills' places: 1000 wide, the photo's own proportions. */
const REFERENCE_WIDTH = 1000;

/**
 * Portal's Spanish keys inside `geometria` (Portal 23/12, strict v1): `foto` with the photo's aspect,
 * the corners, each pill's text and place (`t`, its center `x`/`y` and its side's middle `ax`/`ay`,
 * all 0..1 of the uploaded photo), the figures and the coordinates; and the two switches.
 */
export function zoneLayerFields(layer: ZonePhotoLayer): Record<string, unknown> {
  const aspect = layer.aspect && layer.aspect > 0 ? layer.aspect : 1;
  const frame = { width: REFERENCE_WIDTH, height: REFERENCE_WIDTH / aspect };
  const placed = zoneBurnLabels(layer, frame);
  const rotulos = layer.texts.map((t, i) => {
    const label = placed[i];
    if (!label) return { t, x: 0, y: 0, ax: 0, ay: 0 };
    return { t, x: fraction((label.box.x + label.box.width / 2) / frame.width), y: fraction((label.box.y + label.box.height / 2) / frame.height), ax: fraction(label.anchor.x / frame.width), ay: fraction(label.anchor.y / frame.height) };
  });
  return {
    foto: { aspecto: Math.round(aspect * 10_000) / 10_000, esquinas: layer.corners.map(({ x, y }) => ({ x: fraction(x), y: fraction(y) })), rotulos, ...(layer.summary ? { resumen: layer.summary } : {}), ...(layer.coords ? { coordenadas: layer.coords } : {}) },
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

/** A pill's text: Portal's `{ t, … }` or a bare string. */
const textOf = (value: unknown): unknown => (value && typeof value === 'object' ? (value as Raw).t : value);

/** The corners and their texts, only when every one is sane and they pair up. */
function saneShape(photo: Raw): { corners: LayerPoint[]; texts: string[] } | null {
  const corners: unknown[] = Array.isArray(photo.esquinas) ? photo.esquinas : [];
  const texts: unknown[] = Array.isArray(photo.rotulos) ? photo.rotulos.map(textOf) : [];
  const pairs = corners.length >= 3 && corners.length <= MAX_CORNERS && texts.length === corners.length;
  return pairs && corners.every(isPoint) && texts.every(isText) ? { corners: (corners as LayerPoint[]).map(({ x, y }) => ({ x, y })), texts: texts as string[] } : null;
}

/**
 * The layer rides `geometria` as data since Portal took it (23/12, 211e564be). Portal draws none of it
 * since 27/12, and the server burns only the outline (José 28/12): the figures live in the tables.
 */
export const ZONE_LAYER_TO_PORTAL = true;
const GEOMETRY_MAX = 4096;

/** The zone's geometry with its layer, when Portal takes it and it fits its 4 096 characters; else as it was. */
export function zoneGeometryWithLayer(geometry: string | undefined, layer: ZonePhotoLayer | null): string | undefined {
  if (!ZONE_LAYER_TO_PORTAL || !geometry || !layer) return geometry;
  const parsed = parsedGeometry(geometry);
  if (!parsed) return geometry;
  const merged = JSON.stringify({ ...parsed, ...zoneLayerFields(layer) });
  return merged.length <= GEOMETRY_MAX ? merged : geometry;
}

/**
 * What the server burns on the photo: the outline and its corners, nothing else (José 28/12, IAA of
 * Aucallama: «solo deja las líneas y vértices»). The meters and the figures go as data in `geometria`.
 */
export const zoneStampLayer = (layer: ZonePhotoLayer): ZonePhotoLayer => ({ ...layer, showMeasures: false, showCoords: false, summary: '' });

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
    ...(typeof photo.aspecto === 'number' && Number.isFinite(photo.aspecto) && photo.aspecto > 0 ? { aspect: photo.aspecto } : {}),
  };
}

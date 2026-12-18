/**
 * Drawing on a photo before sending it, and cutting it (José 17/12: «dibujar
 * trazos tanto en el apk como en el pwa»). PURE, the same on the app and the
 * web: every line and the cut live as fractions of the whole photo, so the
 * screen draws them at its size and the file that is sent gets them at the
 * photo's real pixels (`markupPlan`).
 */
import { isWholeImage, toPixels, type PixelCrop } from './cropMath.js';
import { TEXT_COLORS, type Point, type Rect } from './stickerEditor.js';

/** Red first (a site photo marks a fault), then the sticker editor's yellow, green, white and black. */
export const PEN_COLORS = [TEXT_COLORS[4], TEXT_COLORS[3], TEXT_COLORS[5], TEXT_COLORS[0], TEXT_COLORS[1]] as const;
/** Line widths, as a share of the photo's shorter side. */
export const PEN_SIZES = [
  { key: 'fine', label: 'Fino', width: 0.008 },
  { key: 'medium', label: 'Medio', width: 0.016 },
  { key: 'thick', label: 'Grueso', width: 0.032 },
] as const;
/** The whole photo: nothing cut. */
export const WHOLE_PHOTO: Rect = { x: 0, y: 0, width: 1, height: 1 };
/** Minimum step of a line (share of the photo) so a still finger is not thousands of points. */
const PEN_STEP = 0.003;

/** A line: its points over the whole photo (0..1) and its width over the shorter side. */
export type PenStroke = { color: string; width: number; points: Point[] };
export type PhotoMarkup = { strokes: PenStroke[]; crop: Rect };
/** What a canvas draws at the photo's size: the cut in pixels, and the lines in the cut's pixels. */
export type MarkupPlan = { source: PixelCrop; strokes: PenStroke[] };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const blankMarkup = (): PhotoMarkup => ({ strokes: [], crop: WHOLE_PHOTO });

/** A finger at `x`,`y` over the photo drawn at `shown`: the spot of the photo, on its edge when outside it. */
export function markupPointOf(x: number, y: number, shown: Rect): Point {
  return { x: clamp01((x - shown.x) / shown.width), y: clamp01((y - shown.y) / shown.height) };
}

/** A part of the photo (fractions) where it is on screen. */
export function onScreen(fraction: Rect, shown: Rect): Rect {
  return { x: shown.x + fraction.x * shown.width, y: shown.y + fraction.y * shown.height, width: fraction.width * shown.width, height: fraction.height * shown.height };
}

/** The line with the next point, or the same line while the finger barely moved. */
export function extendLine(points: Point[], next: Point): Point[] {
  const last = points[points.length - 1];
  if (last && Math.hypot(next.x - last.x, next.y - last.y) < PEN_STEP) return points;
  return [...points, next];
}

/** A finished line; a tap (one point) is a dot. */
export function addStroke(markup: PhotoMarkup, stroke: PenStroke): PhotoMarkup {
  const [first] = stroke.points;
  if (!first) return markup;
  const points = stroke.points.length === 1 ? [first, first] : stroke.points;
  return { ...markup, strokes: [...markup.strokes, { ...stroke, points }] };
}

export function undoLastStroke(markup: PhotoMarkup): PhotoMarkup {
  return markup.strokes.length ? { ...markup, strokes: markup.strokes.slice(0, -1) } : markup;
}

export const withCrop = (markup: PhotoMarkup, crop: Rect): PhotoMarkup => ({ ...markup, crop });

export const isUntouchedMarkup = (markup: PhotoMarkup): boolean => markup.strokes.length === 0 && isWholeImage(markup.crop, 0);

/** The photo of `size` real pixels with its lines and its cut, ready for a canvas of `source.width × source.height`. */
export function markupPlan(size: { width: number; height: number }, markup: PhotoMarkup): MarkupPlan {
  const source = toPixels(markup.crop, size.width, size.height);
  const unit = Math.min(size.width, size.height);
  const strokes = markup.strokes.map((stroke) => ({
    color: stroke.color,
    width: Math.max(1, Math.round(stroke.width * unit)),
    points: stroke.points.map((point) => ({ x: Math.round(point.x * size.width) - source.originX, y: Math.round(point.y * size.height) - source.originY })),
  }));
  return { source, strokes };
}

/** Photos a browser decodes and a canvas writes back: an animated GIF would lose its motion. */
export const canEditPhoto = (mime: string | null | undefined): boolean => /^image\/(jpeg|png|webp)$/.test(mime ?? '');

/** «IMG_1.HEIC» → «IMG_1-editada.jpg». */
export function editedFileName(fileName: string | null | undefined, png: boolean): string {
  const base = (fileName ?? 'foto').replace(/\.[^.]+$/, '') || 'foto';
  return `${base}-editada.${png ? 'png' : 'jpg'}`;
}

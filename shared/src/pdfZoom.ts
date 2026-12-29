/**
 * The PDF viewer's zoom and its sharp detail, the same on the APK and the web (José 29/12: «como tiene solo zoom de
 * 300 no logro ver bien el mapa», a CAD road plan as PDF). Up to 1600 %. A page is drawn once at a capped size; past
 * it, only what is on screen is drawn again at the zoom's own resolution: tiles on the APK, one canvas per page on the
 * web. PURE: the screens only follow it.
 */
/** 125 % and 250 % are there for the pinch; past 300 % each step is about a third more, up to 1600 %. */
export const PDF_ZOOM_STEPS = [1, 1.25, 1.5, 2, 2.5, 3, 4, 6, 8, 12, 16] as const;
export const PDF_MIN_ZOOM = PDF_ZOOM_STEPS[0];
export const PDF_MAX_ZOOM = Math.max(...PDF_ZOOM_STEPS);
/** The zoom a double tap lands on from 100 % (José 18/11); from any other zoom it goes back to 100 %. */
const DOUBLE_TAP_ZOOM = 2;

const validZoom = (zoom: number): number => (Number.isFinite(zoom) && zoom > 0 ? zoom : PDF_MIN_ZOOM);

/** One step in or out from the current zoom, stopping at both ends. */
export function nextPdfZoom(zoom: number, direction: 1 | -1): number {
  const index = PDF_ZOOM_STEPS.findIndex((step) => step >= zoom);
  const current = index === -1 ? PDF_ZOOM_STEPS.length - 1 : index;
  return PDF_ZOOM_STEPS[Math.max(0, Math.min(PDF_ZOOM_STEPS.length - 1, current + direction))]!;
}

/** The allowed step nearest to the zoom the fingers left (`scale`: how much they spread, 1 = not at all). */
export function pdfZoomAfterPinch(zoom: number, scale: number): number {
  const base = validZoom(zoom);
  const wanted = Number.isFinite(scale) && scale > 0 ? base * scale : base;
  // Nearest by ratio, not by difference: a pinch is a multiplication.
  let nearest: number = PDF_MIN_ZOOM;
  for (const step of PDF_ZOOM_STEPS) {
    if (Math.abs(Math.log(step / wanted)) < Math.abs(Math.log(nearest / wanted))) nearest = step;
  }
  return nearest;
}

/** In to 200 % from 100 %, back to 100 % from any other zoom (José 18/11). */
export function pdfZoomAfterDoubleTap(zoom: number): number {
  return validZoom(zoom) > PDF_MIN_ZOOM ? PDF_MIN_ZOOM : DOUBLE_TAP_ZOOM;
}

/** How far a live pinch preview may scale from a zoom without passing the first or last step. */
export function pdfPinchScaleBounds(zoom: number): { min: number; max: number } {
  const base = validZoom(zoom);
  return { min: Math.min(1, PDF_MIN_ZOOM / base), max: Math.max(1, PDF_MAX_ZOOM / base) };
}

export const pdfZoomLabel = (zoom: number): string => `${Math.round(zoom * 100)} %`;

/** A rectangle in the pages' own frame (dp on the APK, CSS px on the web). */
export type PdfRect = { x: number; y: number; width: number; height: number };

/** One square of the sharp detail: `px` in the drawn page's pixels, `at` where it sits on its page (same frame as the page). */
export type PdfTile = { key: string; px: PdfRect; at: PdfRect };

/** A tile's side in pixels: 1 MB while drawn, and few enough of them to cover a tablet. */
export const PDF_TILE_SIDE = 512;
/** Never more tiles than this at once (about 36 MB of pictures). */
export const PDF_MAX_TILES = 36;
/** Past this density the detail is not sharper to the eye, only heavier. */
export const PDF_DETAIL_MAX_PIXEL_RATIO = 2;
/** The widest a page is ever drawn for its detail, in pixels. */
export const PDF_DETAIL_MAX_WIDTH = 32_768;
/** The page already drawn is enough while it has at least this share of the pixels the zoom wants. */
const SHARP_ENOUGH = 0.9;

/**
 * How wide (in pixels) to draw a page for its detail at this zoom, or null when the page already drawn
 * (`drawnWidth` pixels wide) is sharp enough. `displayWidth`: the page on screen at the zoom.
 */
export function pdfDetailWidth(displayWidth: number, pixelRatio: number, drawnWidth: number): number | null {
  if (!(displayWidth > 0)) return null;
  const ratio = Math.min(PDF_DETAIL_MAX_PIXEL_RATIO, Math.max(1, Number.isFinite(pixelRatio) ? pixelRatio : 1));
  const wanted = Math.min(PDF_DETAIL_MAX_WIDTH, Math.round(displayWidth * ratio));
  return drawnWidth >= wanted * SHARP_ENOUGH ? null : wanted;
}

/** The part of a page (`page`, in the content's frame) inside the view, relative to the page; null when none is. */
export function pdfVisiblePart(page: PdfRect, view: PdfRect): PdfRect | null {
  const left = Math.max(page.x, view.x);
  const top = Math.max(page.y, view.y);
  const right = Math.min(page.x + page.width, view.x + view.width);
  const bottom = Math.min(page.y + page.height, view.y + view.height);
  if (right <= left || bottom <= top) return null;
  return { x: left - page.x, y: top - page.y, width: right - left, height: bottom - top };
}

/** The range of tile indexes a span of pixels covers. */
function tileRange(start: number, length: number, total: number): { first: number; last: number } {
  const first = Math.max(0, Math.floor(start / PDF_TILE_SIDE));
  const last = Math.min(Math.ceil(total / PDF_TILE_SIDE) - 1, Math.floor((start + length - 1) / PDF_TILE_SIDE));
  return { first, last };
}

/** One tile at column `col`, row `row`, clipped to the drawn page. */
function tileAt(col: number, row: number, drawn: { width: number; height: number }, scale: number, prefix: string): PdfTile {
  const x = col * PDF_TILE_SIDE;
  const y = row * PDF_TILE_SIDE;
  const px = { x, y, width: Math.min(PDF_TILE_SIDE, drawn.width - x), height: Math.min(PDF_TILE_SIDE, drawn.height - y) };
  return { key: `${prefix}-${drawn.width}-${col}-${row}`, px, at: { x: x / scale, y: y / scale, width: px.width / scale, height: px.height / scale } };
}

/**
 * The tiles of one page that cover the view, nearest to the view's middle first and never more than `max`.
 * `page` is where the page sits in the content (display units); `drawnWidth` the detail's width in pixels.
 */
export function pdfTilesInView(args: { page: PdfRect; view: PdfRect; drawnWidth: number; prefix: string; max?: number }): PdfTile[] {
  const { page, view, drawnWidth } = args;
  const part = pdfVisiblePart(page, view);
  if (!part || !(drawnWidth > 0) || !(page.width > 0)) return [];
  const scale = drawnWidth / page.width;
  const drawn = { width: Math.round(drawnWidth), height: Math.max(1, Math.round(page.height * scale)) };
  const cols = tileRange(part.x * scale, part.width * scale, drawn.width);
  const rows = tileRange(part.y * scale, part.height * scale, drawn.height);
  const tiles: PdfTile[] = [];
  for (let row = rows.first; row <= rows.last; row += 1) {
    for (let col = cols.first; col <= cols.last; col += 1) tiles.push(tileAt(col, row, drawn, scale, args.prefix));
  }
  const middle = { x: part.x + part.width / 2, y: part.y + part.height / 2 };
  const distance = (tile: PdfTile) => Math.hypot(tile.at.x + tile.at.width / 2 - middle.x, tile.at.y + tile.at.height / 2 - middle.y);
  return tiles.sort((a, b) => distance(a) - distance(b)).slice(0, args.max ?? PDF_MAX_TILES);
}

/** The tiles of every page in view, sharing one budget: the pages nearest the top of the view get theirs first. */
export function pdfTilesByPage(args: { pages: readonly PdfRect[]; view: PdfRect; drawnWidth: number; max?: number }): Map<number, PdfTile[]> {
  const byPage = new Map<number, PdfTile[]>();
  let left = args.max ?? PDF_MAX_TILES;
  args.pages.forEach((page, index) => {
    if (left <= 0) return;
    const tiles = pdfTilesInView({ page, view: args.view, drawnWidth: args.drawnWidth, prefix: String(index), max: left });
    if (!tiles.length) return;
    byPage.set(index, tiles);
    left -= tiles.length;
  });
  return byPage;
}

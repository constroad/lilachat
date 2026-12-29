import { listOffsetAfterZoom, nextPdfZoom, OFFICE_PDF_TEXT, pageAtOffset, pageDisplayHeight, pageOffsets, PDF_PAGE_GAP, sidewaysCenterAfterZoom, type PdfPageSize, pdfPinchScaleBounds, pdfZoomAfterDoubleTap, pdfZoomAfterPinch, pdfZoomLabel, PDF_ZOOM_STEPS } from '@lilachat/shared';
/**
 * The PDF viewer's arithmetic (pending 7, design `visor-archivos`): how wide
 * each page is drawn, where each one starts, which one is on screen and the
 * zoom steps. PURE: the native renderer and the screen only follow it.
 */

/** The steps, up to 1600 % (José 29/12), and their rules live in shared (`pdfZoom.ts`): the web follows them too. */
export { PDF_ZOOM_STEPS };
/** The pages' places and the scroll after a zoom are shared too (`pdfPageLayout.ts`). */
export { listOffsetAfterZoom, pageAtOffset, pageDisplayHeight, pageOffsets, PDF_PAGE_GAP, sidewaysCenterAfterZoom, type PdfPageSize };
/** Side margin of the pages at 100 %, in dp. */
export const PDF_SIDE_MARGIN = 12;
/** A page bitmap never goes past this width: an A4 at 1600 px is ~14 MB while it is drawn. */
const MAX_RENDER_WIDTH = 1600;
/** Widths go in steps, so a small change of width or zoom reuses the page already drawn. */
const RENDER_WIDTH_STEP = 200;

/** The width a page takes on screen at a zoom. */
export function pageDisplayWidth(screenWidth: number, zoom: number): number {
  return Math.max(1, Math.round((screenWidth - PDF_SIDE_MARGIN * 2) * zoom));
}

/** The pixels to ask the renderer for: the display width at the screen's density, stepped and capped. */
export function pageRenderWidth(displayWidth: number, pixelRatio: number): number {
  const wanted = displayWidth * Math.max(1, pixelRatio);
  const stepped = Math.ceil(wanted / RENDER_WIDTH_STEP) * RENDER_WIDTH_STEP;
  return Math.min(MAX_RENDER_WIDTH, Math.max(RENDER_WIDTH_STEP, stepped));
}

export const nextZoom = nextPdfZoom;
export const zoomAfterPinch = pdfZoomAfterPinch;
export const zoomAfterDoubleTap = pdfZoomAfterDoubleTap;

/**
 * A tap of the double tap fails once the finger moves this far, in dp. Without
 * it a flick counted as a tap, and two quick flicks zoomed in (José 30/11).
 */
export const PDF_DOUBLE_TAP_MAX_DISTANCE = 12;
/** How long the list must be still before a double tap zooms, in ms: tapping to stop a fling is not a zoom. */
export const PDF_SCROLL_SETTLE_MS = 400;

/** Whether a double tap may zoom: only on a page that is not scrolling (`lastScrollAt`: the list's last movement, ms). */
export function doubleTapZoomAllowed(lastScrollAt: number | null, now: number): boolean {
  return lastScrollAt === null || now - lastScrollAt >= PDF_SCROLL_SETTLE_MS;
}

export const pinchScaleBounds = pdfPinchScaleBounds;
export const zoomLabel = pdfZoomLabel;

/** «Página 3 de 14»: the counter's label for a screen reader. */
export const pageCounterLabel = (index: number, total: number): string => `Página ${index + 1} de ${total}`;

/** What the bar says under the PDF's name while Portal answers 202 and the download retries (José 15/12). */
export const PDF_OPENING_TEXT = 'Abriendo el PDF…';

/** The line under the name: opening, or «N páginas»; null when the body already says what went wrong. */
export function pdfViewerSubtitle(state: { status: 'loading' } | { status: 'ready'; pages: number } | { status: 'failed' }, kind?: 'office'): string | null {
  if (state.status === 'loading') return kind === 'office' ? OFFICE_PDF_TEXT.preparing : PDF_OPENING_TEXT;
  if (state.status === 'failed' || state.pages <= 0) return null;
  return state.pages === 1 ? '1 página' : `${state.pages} páginas`;
}

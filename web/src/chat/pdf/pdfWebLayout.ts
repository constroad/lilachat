import { pageDisplayHeight, pageOffsets, PDF_PAGE_GAP, type PdfPageSize, type PdfRect } from '@lilachat/shared';

/**
 * The web PDF viewer's own sizes (José 29/12: the browser's viewer stopped at 300-500 % and a plan could not be read).
 * The zoom steps, the pages' places and the detail are shared with the APK; this is only what a browser adds. PURE.
 */
/** Space at each side of the pages, in CSS px. */
export const PDF_WEB_SIDE_MARGIN = 12;
/** On a wide screen a page at 100 % is no wider than this: a desk's 1440 px would draw an A4 taller than three screens. */
export const PDF_WEB_FIT_MAX = 900;
/** The page drawn once is never more pixels than this (16 MB); past it, the detail draws what is on screen. */
const BASE_MAX_PIXELS = 4_000_000;
/** Drawn widths go in steps, so a small change of width reuses the page already drawn. */
const BASE_WIDTH_STEP = 256;

/** A page's width at 100 %: the screen minus the margins, at most `PDF_WEB_FIT_MAX`. */
export function pdfFitWidth(frameWidth: number): number {
  return Math.max(1, Math.min(PDF_WEB_FIT_MAX, Math.round(frameWidth - PDF_WEB_SIDE_MARGIN * 2)));
}

/** The pixels a page is drawn with once: its width at the screen's density, stepped, under the pixel cap. */
export function pdfBaseDrawnWidth(page: PdfPageSize, displayWidth: number, pixelRatio: number): number {
  const ratio = page.width > 0 && page.height > 0 ? page.height / page.width : 1;
  const wanted = Math.ceil((displayWidth * Math.max(1, pixelRatio || 1)) / BASE_WIDTH_STEP) * BASE_WIDTH_STEP;
  const capped = Math.floor(Math.sqrt(BASE_MAX_PIXELS / ratio));
  return Math.max(1, Math.min(wanted, capped));
}

/** Where the pages start sideways: centered while they are narrower than the screen, at the margin once wider. */
export function pdfPagesLeft(frameWidth: number, displayWidth: number): number {
  return Math.max(PDF_WEB_SIDE_MARGIN, Math.round((frameWidth - displayWidth) / 2));
}

/** Each page's box in the scrolled content, and the content's full height. */
export function pdfPageBoxes(pages: readonly PdfPageSize[], displayWidth: number, left: number): { boxes: PdfRect[]; height: number } {
  const offsets = pageOffsets(pages, displayWidth);
  const boxes = pages.map((page, index) => ({ x: left, y: offsets[index]!, width: displayWidth, height: pageDisplayHeight(page, displayWidth) }));
  const last = boxes[boxes.length - 1];
  return { boxes, height: last ? last.y + last.height + PDF_PAGE_GAP : 0 };
}

/** Whether a page is near the view (one screen above or below): only those keep a drawn page in memory. */
export function pdfPageIsNear(box: PdfRect, view: PdfRect): boolean {
  return box.y + box.height >= view.y - view.height && box.y <= view.y + view.height * 2;
}

/**
 * The sideways scroll after a zoom, keeping the spot under `anchorX` (from the left of the screen) on the same spot
 * of the page. The pages' start moves too: centered at 100 % on a desk, at the margin once wider than the screen.
 */
export function pdfScrollLeftAfterZoom(args: { scrollLeft: number; anchorX: number; leftBefore: number; leftAfter: number; ratio: number }): number {
  if (!(args.ratio > 0)) return 0;
  const intoPage = args.scrollLeft + args.anchorX - args.leftBefore;
  return Math.max(0, Math.round(args.leftAfter + intoPage * args.ratio - args.anchorX));
}

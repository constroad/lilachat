/**
 * Where each page of the PDF viewer sits, one under the other, and where the scroll goes after a zoom so the spot
 * under the fingers (or the middle of the screen) stays put. The same on the APK (dp) and the web (CSS px). PURE.
 */
export type PdfPageSize = { width: number; height: number };
/** Space between pages. */
export const PDF_PAGE_GAP = 12;

export function pageDisplayHeight(page: PdfPageSize, displayWidth: number): number {
  if (page.width <= 0 || page.height <= 0) return displayWidth;
  return Math.round((page.height / page.width) * displayWidth);
}

/** Where each page starts in the list (for `getItemLayout` and the counter). */
export function pageOffsets(pages: readonly PdfPageSize[], displayWidth: number): number[] {
  const offsets: number[] = [];
  let next = PDF_PAGE_GAP;
  for (const page of pages) {
    offsets.push(next);
    next += pageDisplayHeight(page, displayWidth) + PDF_PAGE_GAP;
  }
  return offsets;
}

/** The page under the middle of the screen: the one the «3 / 14» counter names. */
export function pageAtOffset(offsets: readonly number[], scrollY: number, viewportHeight: number): number {
  if (offsets.length === 0) return 0;
  const middle = scrollY + viewportHeight / 2;
  let low = 0;
  let high = offsets.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (offsets[mid]! <= middle) low = mid;
    else high = mid - 1;
  }
  return low;
}

/**
 * The sideways scroll after a zoom change, keeping a spot of the screen (the
 * middle for the buttons, the fingers for a pinch) on the same spot of the page.
 */
export function sidewaysCenterAfterZoom(scrollX: number, screenWidth: number, ratio: number, anchorX = screenWidth / 2): number {
  const centered = (scrollX + anchorX) * ratio - anchorX;
  return ratio <= 0 ? 0 : Math.max(0, Math.round(centered));
}

/**
 * The list's scroll after a pinch, keeping the spot under the fingers
 * (`anchorY`, from the top of the list) on the same spot of the same page.
 * The gaps between pages do not grow with the zoom, so it goes by page.
 */
export function listOffsetAfterZoom(args: { before: readonly number[]; after: readonly number[]; scrollY: number; anchorY: number; ratio: number }): number {
  const { before, after, scrollY, anchorY, ratio } = args;
  if (before.length === 0 || !(ratio > 0)) return 0;
  const spot = scrollY + anchorY;
  const index = pageAtOffset(before, spot, 0);
  const intoPage = Math.max(0, spot - before[index]!) * ratio;
  return Math.max(0, Math.round((after[index] ?? 0) + intoPage - anchorY));
}

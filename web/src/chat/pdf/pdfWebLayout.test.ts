import { describe, expect, it } from 'vitest';
import { PDF_PAGE_GAP } from '@lilachat/shared';
import { pdfScrollLeftAfterZoom, pdfBaseDrawnWidth, pdfFitWidth, pdfPageBoxes, pdfPageIsNear, pdfPagesLeft, PDF_WEB_FIT_MAX, PDF_WEB_SIDE_MARGIN } from './pdfWebLayout';

const A4 = { width: 595, height: 842 };
const A3_LANDSCAPE = { width: 1191, height: 842 };

describe('pdfWebLayout (José 29/12: the web’s own PDF viewer)', () => {
  it('a page at 100 % fills a phone minus the margins, and never more than the cap on a desk', () => {
    // Act / Assert
    expect(pdfFitWidth(390)).toBe(390 - PDF_WEB_SIDE_MARGIN * 2);
    expect(pdfFitWidth(1440)).toBe(PDF_WEB_FIT_MAX);
    expect(pdfFitWidth(0)).toBe(1);
  });

  it('draws a page once at its density, stepped, and under the pixel cap', () => {
    // Act / Assert
    expect(pdfBaseDrawnWidth(A4, 366, 3)).toBe(1280);
    expect(pdfBaseDrawnWidth(A3_LANDSCAPE, 14_400, 2)).toBe(2378);
    expect(pdfBaseDrawnWidth({ width: 0, height: 0 }, 200, Number.NaN)).toBe(256);
  });

  it('centers pages narrower than the screen and starts wider ones at the margin', () => {
    // Act / Assert
    expect(pdfPagesLeft(1440, 900)).toBe(270);
    expect(pdfPagesLeft(390, 5000)).toBe(PDF_WEB_SIDE_MARGIN);
  });

  it('places each page under the last with the gap, and measures the whole content', () => {
    // Act
    const { boxes, height } = pdfPageBoxes([A4, A3_LANDSCAPE], 600, 12);
    // Assert
    expect(boxes[0]).toEqual({ x: 12, y: PDF_PAGE_GAP, width: 600, height: 849 });
    expect(boxes[1]!.y).toBe(PDF_PAGE_GAP * 2 + 849);
    expect(height).toBe(boxes[1]!.y + boxes[1]!.height + PDF_PAGE_GAP);
    expect(pdfPageBoxes([], 600, 12)).toEqual({ boxes: [], height: 0 });
  });

  it('only the pages within a screen of the view keep a drawn page', () => {
    // Arrange
    const view = { x: 0, y: 2000, width: 400, height: 800 };
    // Act / Assert
    expect(pdfPageIsNear({ x: 0, y: 1500, width: 400, height: 400 }, view)).toBe(true);
    expect(pdfPageIsNear({ x: 0, y: 3500, width: 400, height: 400 }, view)).toBe(true);
    expect(pdfPageIsNear({ x: 0, y: 200, width: 400, height: 400 }, view)).toBe(false);
    expect(pdfPageIsNear({ x: 0, y: 4500, width: 400, height: 400 }, view)).toBe(false);
  });

  it('keeps the spot under the pointer sideways after a zoom, even as the pages stop being centered', () => {
    // Act: 100 % → 200 % on a desk, pointer 700 px in, page centered at 270 px.
    const left = pdfScrollLeftAfterZoom({ scrollLeft: 0, anchorX: 700, leftBefore: 270, leftAfter: 12, ratio: 2 });
    // Assert: that spot was 430 px into the page; now 860 px into it, still under the pointer.
    expect(left + 700).toBe(12 + 860);
    expect(pdfScrollLeftAfterZoom({ scrollLeft: 0, anchorX: 300, leftBefore: 12, leftAfter: 12, ratio: 0.5 })).toBe(0);
    expect(pdfScrollLeftAfterZoom({ scrollLeft: 50, anchorX: 10, leftBefore: 12, leftAfter: 12, ratio: Number.NaN })).toBe(0);
  });
});

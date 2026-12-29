import { describe, expect, it } from 'vitest';
import { nextPdfZoom, pdfDetailWidth, pdfPinchScaleBounds, pdfTilesByPage, pdfTilesInView, pdfVisiblePart, pdfZoomAfterDoubleTap, pdfZoomAfterPinch, pdfZoomLabel, PDF_DETAIL_MAX_WIDTH, PDF_MAX_ZOOM, PDF_TILE_SIDE } from './pdfZoom.js';

describe('pdf zoom steps (José 29/12: 300 % was not enough to read a plan)', () => {
  it('goes up to 1600 % by steps and stops at both ends', () => {
    // Act / Assert
    expect(PDF_MAX_ZOOM).toBe(16);
    expect(nextPdfZoom(3, 1)).toBe(4);
    expect(nextPdfZoom(12, 1)).toBe(16);
    expect(nextPdfZoom(16, 1)).toBe(16);
    expect(nextPdfZoom(1, -1)).toBe(1);
    expect(nextPdfZoom(5, -1)).toBe(4);
    expect(nextPdfZoom(99, -1)).toBe(12);
    expect(pdfZoomLabel(16)).toBe('1600 %');
  });

  it('a pinch lands on the nearest step, now past 300 %', () => {
    // Act / Assert
    expect(pdfZoomAfterPinch(3, 1.4)).toBe(4);
    expect(pdfZoomAfterPinch(8, 1.9)).toBe(16);
    expect(pdfZoomAfterPinch(1, 500)).toBe(16);
    expect(pdfZoomAfterPinch(16, 0.01)).toBe(1);
    expect(pdfZoomAfterPinch(Number.NaN, 3)).toBe(3);
    expect(pdfZoomAfterPinch(6, Number.NaN)).toBe(6);
  });

  it('a double tap keeps José’s rule: 100 → 200, anything else back to 100', () => {
    // Act / Assert
    expect(pdfZoomAfterDoubleTap(1)).toBe(2);
    expect(pdfZoomAfterDoubleTap(12)).toBe(1);
    expect(pdfZoomAfterDoubleTap(Number.NaN)).toBe(2);
  });

  it('the live pinch preview may grow up to 1600 %', () => {
    // Act / Assert
    expect(pdfPinchScaleBounds(1)).toEqual({ min: 1, max: 16 });
    expect(pdfPinchScaleBounds(16)).toEqual({ min: 1 / 16, max: 1 });
  });
});

describe('pdfDetailWidth', () => {
  it('needs no detail while the page already drawn is sharp', () => {
    // Act / Assert
    expect(pdfDetailWidth(366, 2.625, 1000)).toBeNull();
    expect(pdfDetailWidth(732, 2, 1400)).toBeNull();
  });

  it('asks for the zoom’s pixels, at no more than twice the density', () => {
    // Act / Assert
    expect(pdfDetailWidth(1464, 2.625, 1600)).toBe(2928);
    expect(pdfDetailWidth(1464, 1, 1000)).toBe(1464);
    expect(pdfDetailWidth(1464, Number.NaN, 1000)).toBe(1464);
  });

  it('never draws a page wider than the cap, and a broken width asks for nothing', () => {
    // Act / Assert
    expect(pdfDetailWidth(40_000, 2, 1600)).toBe(PDF_DETAIL_MAX_WIDTH);
    expect(pdfDetailWidth(0, 2, 1600)).toBeNull();
    expect(pdfDetailWidth(Number.NaN, 2, 1600)).toBeNull();
  });
});

describe('pdfVisiblePart', () => {
  it('gives the piece of the page on screen, relative to the page', () => {
    // Act / Assert
    expect(pdfVisiblePart({ x: 12, y: 100, width: 1000, height: 800 }, { x: 200, y: 0, width: 400, height: 500 })).toEqual({ x: 188, y: 0, width: 400, height: 400 });
  });

  it('a page out of the view has no visible part', () => {
    // Act / Assert
    expect(pdfVisiblePart({ x: 0, y: 900, width: 100, height: 100 }, { x: 0, y: 0, width: 400, height: 900 })).toBeNull();
  });
});

describe('pdfTilesInView', () => {
  const page = { x: 0, y: 0, width: 1000, height: 1000 };

  it('covers only the view with tiles of the drawn page, middle first', () => {
    // Act: the page drawn at 2048 px, the view on its top-left 300 × 300.
    const tiles = pdfTilesInView({ page, view: { x: 0, y: 0, width: 300, height: 300 }, drawnWidth: 2048, prefix: '0' });
    // Assert: 600 px of the drawing → 2 × 2 tiles, each 250 display units.
    expect(tiles).toHaveLength(4);
    expect(tiles[0]!.px).toEqual({ x: 0, y: 0, width: PDF_TILE_SIDE, height: PDF_TILE_SIDE });
    expect(tiles.map((tile) => tile.at.width)).toEqual([250, 250, 250, 250]);
    expect(new Set(tiles.map((tile) => tile.key)).size).toBe(4);
  });

  it('clips the last row and column to the page', () => {
    // Act
    const tiles = pdfTilesInView({ page, view: { x: 950, y: 950, width: 300, height: 300 }, drawnWidth: 1100, prefix: '0' });
    // Assert
    expect(tiles).toHaveLength(1);
    expect(tiles[0]!.px).toEqual({ x: 1024, y: 1024, width: 76, height: 76 });
  });

  it('never passes the budget, and asks nothing for a page out of sight or a broken width', () => {
    // Act / Assert
    expect(pdfTilesInView({ page, view: { x: 0, y: 0, width: 1000, height: 1000 }, drawnWidth: 32_768, prefix: '0', max: 5 })).toHaveLength(5);
    expect(pdfTilesInView({ page, view: { x: 0, y: 2000, width: 10, height: 10 }, drawnWidth: 2048, prefix: '0' })).toEqual([]);
    expect(pdfTilesInView({ page, view: { x: 0, y: 0, width: 10, height: 10 }, drawnWidth: 0, prefix: '0' })).toEqual([]);
  });
});

describe('pdfTilesByPage', () => {
  it('shares one budget among the pages in view, and skips the ones out of sight', () => {
    // Arrange
    const pages = [{ x: 0, y: 0, width: 1000, height: 1000 }, { x: 0, y: 1012, width: 1000, height: 1000 }, { x: 0, y: 5000, width: 1000, height: 1000 }];
    // Act
    const byPage = pdfTilesByPage({ pages, view: { x: 0, y: 800, width: 400, height: 400 }, drawnWidth: 2048, max: 6 });
    // Assert
    expect([...byPage.keys()]).toEqual([0, 1]);
    expect([...byPage.values()].flat().length).toBeLessThanOrEqual(6);
    expect(byPage.has(2)).toBe(false);
  });
});

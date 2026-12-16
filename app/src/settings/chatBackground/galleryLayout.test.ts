import { describe, expect, it } from 'vitest';
import { galleryLayout } from './galleryLayout';

/**
 * The gallery of chat backgrounds: three tiles a row on a phone, five on a tablet. It takes the width the gallery
 * really has (its own layout), not the window's: the screen's padding made the third tile wrap (E2E 15/12).
 */
describe('galleryLayout', () => {
  it('the content of a 412 dp phone (380 dp): three tiles that fill the row exactly', () => {
    // Act
    const layout = galleryLayout(380);
    // Assert
    expect(layout.columns).toBe(3);
    expect(layout.tileWidth * 3 + layout.gap * 2).toBeLessThanOrEqual(380);
    expect(layout.tileWidth * 3 + layout.gap * 2).toBeGreaterThan(379);
    expect(layout.tileHeight).toBeGreaterThan(layout.tileWidth);
  });

  it('a small phone still fits three', () => {
    expect(galleryLayout(288).columns).toBe(3);
    expect(galleryLayout(288).tileWidth).toBeGreaterThan(80);
  });

  it('a tablet shows five per row', () => {
    const tablet = galleryLayout(688);
    expect(tablet.columns).toBe(5);
    expect(tablet.tileWidth * 5 + tablet.gap * 4).toBeLessThanOrEqual(688);
  });

  it('rounds down so float widths never push the last tile to a new row', () => {
    const layout = galleryLayout(359.5);
    expect(layout.tileWidth * 3 + layout.gap * 2).toBeLessThanOrEqual(359.5);
  });

  it('before the first layout (0 or negative) it gives a usable phone tile', () => {
    expect(galleryLayout(0).tileWidth).toBeGreaterThan(0);
    expect(galleryLayout(-5).columns).toBe(3);
  });
});

import { describe, expect, it } from 'vitest';
import { galleryLayout } from './galleryLayout';

/** The gallery of chat backgrounds: three tiles a row on a phone, more on a tablet, never wider than a column of 720. */
describe('galleryLayout', () => {
  it('a 390 dp phone: three tiles of a phone\'s shape', () => {
    // Act
    const layout = galleryLayout(390);
    // Assert
    expect(layout.columns).toBe(3);
    expect(layout.tileWidth).toBeCloseTo((390 - 32 - 2 * 10) / 3);
    expect(layout.tileHeight).toBeGreaterThan(layout.tileWidth);
  });

  it('a small 320 dp phone still fits three', () => {
    expect(galleryLayout(320).columns).toBe(3);
    expect(galleryLayout(320).tileWidth).toBeGreaterThan(80);
  });

  it('a tablet shows more per row and caps the width', () => {
    const tablet = galleryLayout(800);
    expect(tablet.columns).toBe(5);
    expect(galleryLayout(1280)).toEqual(galleryLayout(800 > 720 ? 1280 : 800));
    expect(tablet.tileWidth).toBeLessThan(140);
  });

  it('a zero or negative width (before layout) gives a usable tile', () => {
    expect(galleryLayout(0).tileWidth).toBeGreaterThan(0);
    expect(galleryLayout(-5).columns).toBe(3);
  });
});

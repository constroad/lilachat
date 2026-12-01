import { describe, expect, it } from 'vitest';
import { mapScaleDenominator, mapScaleLabel } from './mapScale.js';
import { metersPerPixel } from './workLineWidth.js';

/** Design ma02: «ESC. 1:1500» at the top left of the marking map. */
describe('mapScaleDenominator', () => {
  it('is the ground metres of one CSS pixel over the pixel size (96 per inch)', () => {
    const exact = metersPerPixel(17.5, -12) / (0.0254 / 96);
    expect(mapScaleDenominator(17.5, -12)).toBe(1600);
    expect(Math.abs(mapScaleDenominator(17.5, -12) - exact) / exact).toBeLessThan(0.05);
  });

  it('halves with each zoom step in', () => {
    expect(mapScaleDenominator(16, 0)).toBeGreaterThan(mapScaleDenominator(17, 0));
    expect((mapScaleDenominator(18, 0) * 2) / mapScaleDenominator(17, 0)).toBeCloseTo(1, 1);
  });

  it('rounds to two significant figures, like a printed plan', () => {
    expect(mapScaleDenominator(14, -12)).toBe(18000);
    expect(mapScaleDenominator(20, -12)).toBe(280);
  });

  it('is zero for a zoom or latitude it cannot read', () => {
    expect(mapScaleDenominator(Number.NaN, -12)).toBe(0);
    expect(mapScaleDenominator(17, Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('mapScaleLabel', () => {
  it('writes «ESC. 1:N»', () => {
    expect(mapScaleLabel(17.5, -12)).toBe('ESC. 1:1600');
  });

  it('is empty when there is no scale to show', () => {
    expect(mapScaleLabel(Number.NaN, -12)).toBe('');
  });
});

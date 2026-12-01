import { metersPerPixel } from './workLineWidth.js';

/**
 * «ESC. 1:1500» at the top left of the marking map (design ma02). One CSS pixel (or Android dp) is
 * 1/96 of an inch on screen; the scale is how many of those the ground holds. Rounded to two
 * significant figures, like a printed plan. PURE.
 */
const CSS_PIXEL_M = 0.0254 / 96;
const SIGNIFICANT = 2;
const DECIMAL = 10;

const twoFigures = (value: number): number => {
  const step = DECIMAL ** Math.max(0, Math.floor(Math.log10(value)) + 1 - SIGNIFICANT);
  return Math.round(value / step) * step;
};

/** N in «1:N», or 0 when the zoom or the latitude cannot be read. */
export function mapScaleDenominator(zoom: number, latitude: number): number {
  if (!Number.isFinite(zoom) || !Number.isFinite(latitude)) return 0;
  const exact = metersPerPixel(zoom, latitude) / CSS_PIXEL_M;
  return exact > 0 ? twoFigures(exact) : 0;
}

export function mapScaleLabel(zoom: number, latitude: number): string {
  const denominator = mapScaleDenominator(zoom, latitude);
  return denominator ? `ESC. 1:${denominator}` : '';
}

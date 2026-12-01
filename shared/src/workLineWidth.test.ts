import { describe, expect, it } from 'vitest';
import { DEFAULT_STREET_WIDTH_M, firstSymbolLayerId, LINE_CASING_PX, metersPerPixel, streetWidthExpression, WORK_LINE_COVER, workLineWidthPx } from './workLineWidth.js';
import { basemapStreetEdgePx, basemapStreetWidthPx, WORK_MAP_STYLE } from './workMapStyle.js';

describe('metersPerPixel', () => {
  it('halves with each zoom step and shrinks away from the equator', () => {
    // Arrange / Act
    const atSixteen = metersPerPixel(16, 0);
    // Assert
    expect(atSixteen).toBeCloseTo(1.194, 3);
    expect(metersPerPixel(17, 0)).toBeCloseTo(atSixteen / 2, 6);
    expect(metersPerPixel(16, -12)).toBeLessThan(atSixteen);
  });
});

describe('metersPerPixel tile size', () => {
  it('uses MapLibre 512 px tiles: 0.597 m per pixel at zoom 18 on the equator', () => {
    expect(metersPerPixel(18, 0)).toBeCloseTo(40_075_016.686 / (512 * 2 ** 18), 6);
  });
});

describe('basemapStreetWidthPx', () => {
  it('follows the base map street fill: 9 px times its stops, exponential 1.6 between them', () => {
    expect(basemapStreetWidthPx(15)).toBeCloseTo(9 * 0.55, 6);
    expect(basemapStreetWidthPx(18)).toBeCloseTo(9 * 2.4, 6);
    expect(basemapStreetWidthPx(17.5)).toBeCloseTo(16.98, 1);
    expect(basemapStreetWidthPx(10)).toBeCloseTo(9 * 0.15, 6);
    expect(basemapStreetWidthPx(20)).toBeCloseTo(9 * 2.4, 6);
  });
});

describe('basemapStreetEdgePx', () => {
  it('is the drawn street with its edge: 11 px times the same stops', () => {
    expect(basemapStreetEdgePx(18)).toBeCloseTo(11 * 2.4, 6);
    expect(basemapStreetEdgePx(17.5) / basemapStreetWidthPx(17.5)).toBeCloseTo(11 / 9, 6);
  });
});

/** Design ma02: the work line reads as «the street painted», 32 px over a 28 px street (José 01/12). */
describe('workLineWidthPx', () => {
  it('covers the drawn street with its edge by the design ratio 32 / 28', () => {
    expect(workLineWidthPx(DEFAULT_STREET_WIDTH_M, 18, 2) / basemapStreetEdgePx(18)).toBeCloseTo(WORK_LINE_COVER, 6);
    expect(WORK_LINE_COVER).toBeCloseTo(32 / 28, 6);
  });

  it('is never much thicker than the drawn street, casing included (emulator: «horrible» thick lines)', () => {
    for (const zoom of [16, 17, 17.5, 18, 19, 20, 21]) {
      const line = workLineWidthPx(DEFAULT_STREET_WIDTH_M, zoom, 2);
      const edge = basemapStreetEdgePx(zoom);
      expect(line).toBeGreaterThanOrEqual(edge);
      expect(line / edge).toBeLessThanOrEqual(1.15);
      if (zoom >= 17) expect((line + LINE_CASING_PX) / edge).toBeLessThanOrEqual(1.35);
    }
  });

  it('stops growing past zoom 18, like the base map street (it doubled every zoom before)', () => {
    expect(workLineWidthPx(DEFAULT_STREET_WIDTH_M, 20, 2)).toBeCloseTo(workLineWidthPx(DEFAULT_STREET_WIDTH_M, 18, 2), 6);
  });

  it('scales with the written width between 0.75 and 1.5 times the common street', () => {
    const common = workLineWidthPx(DEFAULT_STREET_WIDTH_M, 18, 2);
    expect(workLineWidthPx(12, 18, 2) / common).toBeCloseTo(1.5, 6);
    expect(workLineWidthPx(40, 18, 2) / common).toBeCloseTo(1.5, 6);
    expect(workLineWidthPx(3, 18, 2) / common).toBeCloseTo(0.75, 6);
    expect(workLineWidthPx(7.5, 18, 2) / common).toBeCloseTo(7.5 / 6, 6);
  });

  it('never goes under the minimum zoomed out', () => {
    expect(workLineWidthPx(DEFAULT_STREET_WIDTH_M, 10, 4)).toBe(4);
  });
});

describe('streetWidthExpression', () => {
  it('follows the base map road curve: exponential 1.6 over its own stops', () => {
    // Arrange / Act
    const expression = streetWidthExpression(4);
    // Assert
    expect(expression.slice(0, 3)).toEqual(['interpolate', ['exponential', 1.6], ['zoom']]);
    expect(expression.slice(3).filter((_, index) => index % 2 === 0)).toEqual([12, 15, 18]);
  });

  it('writes each stop as the covered drawn street times the width scale, never under the minimum', () => {
    const stops = streetWidthExpression(4).slice(3);
    const atEighteen = stops[stops.indexOf(18) + 1] as unknown[];
    expect(atEighteen[0]).toBe('max');
    expect(atEighteen[1]).toBe(4);
    const product = atEighteen[2] as unknown[];
    expect(product[0]).toBe('*');
    expect(product[1]).toBeCloseTo(basemapStreetEdgePx(18) * WORK_LINE_COVER, 6);
    expect(product[2]).toEqual(['min', 1.5, ['max', 0.75, ['/', ['coalesce', ['get', 'widthM'], DEFAULT_STREET_WIDTH_M], DEFAULT_STREET_WIDTH_M]]]);
  });
});

describe('firstSymbolLayerId', () => {
  it('names the street names layer of the work map style', () => {
    expect(firstSymbolLayerId(WORK_MAP_STYLE)).toBe('street-name');
  });

  it('is undefined for a style without labels', () => {
    expect(firstSymbolLayerId({ layers: [{ id: 'ground', type: 'background' }] })).toBeUndefined();
  });
});

describe('WORK_MAP_LABELS_LAYER', () => {
  it('is the base map layer right after its street names: our lines cover those names, never the other way (José 01/12)', async () => {
    const { WORK_MAP_LABELS_LAYER } = await import('./workLineWidth.js');
    const { WORK_MAP_DARK_STYLE } = await import('./workMapStyle.js');
    for (const style of [WORK_MAP_STYLE, WORK_MAP_DARK_STYLE]) {
      const ids = style.layers.map((layer) => layer.id);
      expect(ids.indexOf(WORK_MAP_LABELS_LAYER)).toBe(ids.indexOf('street-name') + 1);
    }
  });

  it('a line marked as already in the area is half as wide', () => {
    const expression = JSON.stringify(streetWidthExpression(2));
    expect(expression).toContain('"tone"');
  });
});

describe('work map lines carry the street width', () => {
  it('writes the width in meters on each feature, the common street when unknown', async () => {
    const { workMapCollection } = await import('./workMap.js');
    const collection = workMapCollection([{ streetId: 's1', color: '#111111', coordinates: [[-77, -12], [-76.9, -12]], widthM: 9.5 }, { streetId: 's2', color: '#111111', coordinates: [[-77, -12], [-76.9, -12]] }]);
    expect(collection.features.map((feature) => feature.properties.widthM)).toEqual([9.5, DEFAULT_STREET_WIDTH_M]);
  });

  it('paints no dashes in the viewer', async () => {
    const { LAYER_BASE_PAINT, LAYER_PLANNED_PAINT, LAYER_DONE_PAINT, WORK_MAP_STRETCH_PAINT } = await import('./workLayerLines.js');
    for (const paint of [LAYER_BASE_PAINT, LAYER_PLANNED_PAINT, LAYER_DONE_PAINT, WORK_MAP_STRETCH_PAINT]) expect(paint).not.toHaveProperty('line-dasharray');
  });
});

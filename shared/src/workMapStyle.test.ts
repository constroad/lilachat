import { describe, expect, it } from 'vitest';
import { ROAD_SOURCE_LAYERS } from './workStreetPick.js';
import { DARK_MAP_PALETTE, LIGHT_MAP_PALETTE, WORK_MAP_DARK_STYLE, WORK_MAP_STYLE, workMapStyleFor } from './workMapStyle.js';

/**
 * José 09/11: «ese mapa no me gusta… se ve feo, no se parece en nada a tus diseños». The base
 * was OpenFreeMap's positron: washed-out gray, with the streets in English («Moquegua Street»).
 * The Stitch design (o-01) draws white blocks, wide light streets and the names in Spanish, in
 * capitals. Same free tiles (no token, no card), a style of our own.
 */
const layers = WORK_MAP_STYLE.layers;
const textFields = layers.flatMap((layer) => (layer.layout && 'text-field' in layer.layout ? [JSON.stringify(layer.layout['text-field'])] : []));

describe('the base map of the work map', () => {
  it('reads OpenFreeMap\'s free vector tiles and fonts', () => {
    // Arrange / Act
    const sources = Object.values(WORK_MAP_STYLE.sources);
    // Assert
    expect(sources).toEqual([{ type: 'vector', url: 'https://tiles.openfreemap.org/planet' }]);
    expect(WORK_MAP_STYLE.glyphs).toBe('https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf');
  });

  it('names every street in Spanish (the local name, never the English one) and in capitals', () => {
    expect(textFields.length).toBeGreaterThan(0);
    expect(textFields.every((field) => !field.includes('name_en') && !field.includes('name:en'))).toBe(true);
    expect(textFields.every((field) => field.includes('"upcase"') && field.includes('"name"'))).toBe(true);
  });

  it('keeps drawing the road layers a tap on a street reads', () => {
    const roadLayers = layers.filter((layer) => 'source-layer' in layer && ROAD_SOURCE_LAYERS.includes(layer['source-layer'] ?? ''));
    expect(roadLayers.map((layer) => layer['source-layer'])).toEqual(expect.arrayContaining(['transportation', 'transportation_name']));
  });

  it('every layer has its own id and paints only colors the map can read (no CSS variables)', () => {
    const ids = layers.map((layer) => layer.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(JSON.stringify(layers)).not.toContain('var(--');
  });
});

/** Audit 20/11 (mapa-v2-movil): in dark mode the base map stayed light; Stitch draws it dark. */
describe('the dark base map', () => {
  it('follows the theme: dark style in dark mode, the light one otherwise', () => {
    expect(workMapStyleFor(true)).toBe(WORK_MAP_DARK_STYLE);
    expect(workMapStyleFor(false)).toBe(WORK_MAP_STYLE);
  });

  it('uses the same free tiles and the same layer ids, so switching only repaints', () => {
    expect(WORK_MAP_DARK_STYLE.sources).toEqual(WORK_MAP_STYLE.sources);
    expect(WORK_MAP_DARK_STYLE.layers.map((layer) => layer.id)).toEqual(layers.map((layer) => layer.id));
  });

  it('paints a dark ground, not the light one', () => {
    const ground = WORK_MAP_DARK_STYLE.layers.find((layer) => layer.id === 'ground');
    const color = String(ground?.paint?.['background-color']);
    expect(color).not.toBe(LIGHT_MAP_PALETTE.ground);
    expect(Number(/(\d+)%\)$/.exec(color)?.[1])).toBeLessThan(20);
  });
});

/** José 27/11: «que el mapa en dark mode se vea más parecido a los tonos de Waze», like Portal's (9abf42a49). */
describe('the dark base map reads like a navigation app', () => {
  const lightness = (hsl: string) => Number(/,\s*(\d+)%\)$/.exec(hsl)?.[1]);
  const hue = (hsl: string) => Number(/hsl\((\d+)/.exec(hsl)?.[1]);
  it('roads are clearly lighter than the land', () => {
    expect(lightness(DARK_MAP_PALETTE.road) - lightness(DARK_MAP_PALETTE.ground)).toBeGreaterThanOrEqual(15);
  });
  it('parks are green and every name is light on a dark halo', () => {
    expect(hue(DARK_MAP_PALETTE.park)).toBeGreaterThanOrEqual(120);
    expect(hue(DARK_MAP_PALETTE.park)).toBeLessThanOrEqual(160);
    // APK 01/12: «PACHACÁMAC» in near-white read louder than the work; a place name is a toned slate, a step above the street names.
    expect(lightness(DARK_MAP_PALETTE.placeLabel)).toBeGreaterThanOrEqual(65);
    expect(lightness(DARK_MAP_PALETTE.placeLabel)).toBeLessThanOrEqual(75);
    expect(lightness(DARK_MAP_PALETTE.label) - lightness(DARK_MAP_PALETTE.halo)).toBeGreaterThanOrEqual(45);
    expect(lightness(DARK_MAP_PALETTE.halo)).toBeLessThanOrEqual(12);
  });
});

/** José 01/12: the base map's street names were too strong next to the work's own labels and numbers. */
describe('the base map street names stay quiet', () => {
  const lightness = (hsl: string) => Number(/,\s*(\d+)%\)$/.exec(hsl)?.[1]);
  const saturation = (hsl: string) => Number(/,\s*(\d+)%,/.exec(hsl)?.[1]);
  const streetName = (style: typeof WORK_MAP_STYLE) => style.layers.find((layer) => layer.id === 'street-name');

  it('are regular weight, 9 px zoomed out to 11 px at block level, in both themes', () => {
    for (const style of [WORK_MAP_STYLE, WORK_MAP_DARK_STYLE]) {
      expect(streetName(style)?.layout?.['text-font']).toEqual(['Noto Sans Regular']);
      expect(streetName(style)?.layout?.['text-size']).toEqual(['interpolate', ['linear'], ['zoom'], 14, 9, 18, 11]);
    }
  });

  it('are a light grey on the light map and a muted slate on the dark one, quieter than place names', () => {
    expect(LIGHT_MAP_PALETTE.label).toBe('hsl(222, 10%, 58%)');
    expect(saturation(DARK_MAP_PALETTE.label)).toBeLessThanOrEqual(16);
    expect(lightness(DARK_MAP_PALETTE.label)).toBeGreaterThanOrEqual(55);
    expect(lightness(DARK_MAP_PALETTE.label)).toBeLessThan(lightness(DARK_MAP_PALETTE.placeLabel));
    expect(streetName(WORK_MAP_DARK_STYLE)?.paint?.['text-color']).toBe(DARK_MAP_PALETTE.label);
  });

  it('keep room around them, so they give way near a work number or label (added later, placed first)', () => {
    expect(Number(streetName(WORK_MAP_STYLE)?.layout?.['text-padding'])).toBeGreaterThanOrEqual(4);
  });
});

/**
 * José 01/12, «todo lo relacionado a mapas»: every map gets ma02's quiet plan. Blocks barely there, avenues
 * the colour of any street (the yellow one in light, the bright blue one in dark read louder than the work),
 * parks kept but muted; the work's lines and names are the only strong colour.
 */
describe('the quiet plan of ma02 on every map', () => {
  const parts = (hsl: string) => /hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)/.exec(hsl)!.slice(1).map(Number) as [number, number, number];
  const palettes = [LIGHT_MAP_PALETTE, DARK_MAP_PALETTE];
  const paintOf = (style: typeof WORK_MAP_STYLE, id: string) => style.layers.find((layer) => layer.id === id)?.paint;

  it('the light land, streets and their edges are the prototype\'s', () => {
    expect(LIGHT_MAP_PALETTE.ground).toBe('hsl(90, 7%, 92%)');
    expect(LIGHT_MAP_PALETTE.road).toBe('hsl(0, 0%, 100%)');
    expect(LIGHT_MAP_PALETTE.roadEdge).toBe('hsl(97, 9%, 80%)');
  });

  it('avenues take the colour of the streets, in both themes', () => {
    for (const palette of palettes) {
      expect(palette.majorRoad).toBe(palette.road);
      expect(palette.majorEdge).toBe(palette.roadEdge);
    }
    for (const [style, palette] of [[WORK_MAP_STYLE, LIGHT_MAP_PALETTE], [WORK_MAP_DARK_STYLE, DARK_MAP_PALETTE]] as const) {
      expect(paintOf(style, 'avenue')?.['line-color']).toBe(palette.road);
      expect(paintOf(style, 'avenue-edge')?.['line-color']).toBe(palette.roadEdge);
    }
  });

  it('blocks are barely visible against the land', () => {
    for (const palette of palettes) {
      const ground = parts(palette.ground)[2];
      expect(Math.abs(parts(palette.block)[2] - ground)).toBeLessThanOrEqual(2);
      expect(Math.abs(parts(palette.blockEdge)[2] - ground)).toBeLessThanOrEqual(4);
    }
  });

  it('parks stay green but muted, close to the land', () => {
    for (const palette of palettes) {
      const [hue, saturation, lightness] = parts(palette.park);
      expect(hue).toBeGreaterThanOrEqual(90);
      expect(hue).toBeLessThanOrEqual(160);
      expect(saturation).toBeLessThanOrEqual(18);
      expect(Math.abs(lightness - parts(palette.ground)[2])).toBeLessThanOrEqual(6);
      expect(parts(palette.parkText)[1]).toBeLessThanOrEqual(18);
    }
  });
});

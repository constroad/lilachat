import { describe, expect, it } from 'vitest';
import { basemapOverrides, QUIET_HIDDEN_LAYERS } from './workMapQuiet.js';
import { DARK_MAP_PALETTE, LIGHT_MAP_PALETTE, WORK_MAP_DARK_STYLE, WORK_MAP_STYLE } from './workMapStyle.js';
import { basemapNameFilter } from './workStreetLabels.js';

const byId = (overrides: ReturnType<typeof basemapOverrides>, id: string) => overrides.find((override) => override.id === id);
const styleLayer = (id: string) => WORK_MAP_STYLE.layers.find((layer) => layer.id === id);

/** Design ma02: while marking streets the plan goes quiet — no blocks, parks or place names, avenues like streets. */
describe('basemapOverrides', () => {
  it('hides blocks, parks, green, place and park names while marking', () => {
    const overrides = basemapOverrides(LIGHT_MAP_PALETTE, { quiet: true, names: [] });
    expect(QUIET_HIDDEN_LAYERS).toEqual(['block', 'park', 'green', 'place-name', 'park-name']);
    for (const id of QUIET_HIDDEN_LAYERS) expect(byId(overrides, id)?.layout).toEqual({ visibility: 'none' });
  });

  it('shows them again elsewhere, so the same layers switch back without a new style', () => {
    const overrides = basemapOverrides(LIGHT_MAP_PALETTE, { quiet: false, names: [] });
    for (const id of QUIET_HIDDEN_LAYERS) expect(byId(overrides, id)?.layout).toEqual({ visibility: 'visible' });
  });

  it('paints avenues like ordinary streets while marking, in the light and the dark palette', () => {
    for (const palette of [LIGHT_MAP_PALETTE, DARK_MAP_PALETTE]) {
      const overrides = basemapOverrides(palette, { quiet: true, names: [] });
      expect(byId(overrides, 'avenue')?.paint?.['line-color']).toBe(palette.road);
      expect(byId(overrides, 'avenue-edge')?.paint?.['line-color']).toBe(palette.roadEdge);
      expect(byId(overrides, 'avenue')?.paint?.['line-width']).toEqual(styleLayer('street')?.paint?.['line-width']);
    }
  });

  it('gives avenues back their own paint outside the marking screen', () => {
    const overrides = basemapOverrides(LIGHT_MAP_PALETTE, { quiet: false, names: [] });
    expect(byId(overrides, 'avenue')?.paint).toEqual(styleLayer('avenue')?.paint);
    expect(byId(overrides, 'avenue-edge')?.paint).toEqual(styleLayer('avenue-edge')?.paint);
  });

  it('filters the base map street name by our streets on every screen', () => {
    expect(byId(basemapOverrides(LIGHT_MAP_PALETTE, { quiet: false, names: ['jr. monje'] }), 'street-name')?.filter).toEqual(basemapNameFilter(['jr. monje']));
  });

  it('only touches layers the base map style has, with their own type', () => {
    for (const override of basemapOverrides(DARK_MAP_PALETTE, { quiet: true, names: [] })) expect(styleLayer(override.id)?.type).toBe(override.type);
  });

  // APK 01/12: a new style on a theme switch put the work's sources back in a random order (the faint base line
  // landed over the orange) and dropped these overrides. The map keeps its first style; the theme is paint.
  it('paints every layer of the style in the palette asked, so a theme switch needs no new style', () => {
    const overrides = basemapOverrides(DARK_MAP_PALETTE, { quiet: false, names: [] });
    expect(overrides.map((override) => override.id)).toEqual(WORK_MAP_DARK_STYLE.layers.map((layer) => layer.id));
    for (const layer of WORK_MAP_DARK_STYLE.layers) expect(byId(overrides, layer.id)?.paint).toEqual(layer.paint);
  });
});


import { workMapStyle, type MapPalette, type MapStyleLayer } from './workMapStyle.js';
import { basemapNameFilter } from './workStreetLabels.js';

/**
 * The base map changes a map keeps open, layer by layer (no new style: no reload flash).
 * Marking streets (design ma02) the plan goes quiet: no blocks, parks, green or place and park names,
 * and avenues look like ordinary streets, so the streets being picked are all that stands out.
 * Everywhere, the base map's grey name of our labeled streets is filtered out (they carry our label).
 * The list is the same on every screen, so turning a change off writes the style's own value back.
 * It also carries every layer's paint for the theme on screen (see `basemapOverrides`).
 * PURE: the web applies it with `setLayoutProperty`/`setPaintProperty`/`setFilter`, the APK with
 * `Layer`s that reuse the style's ids.
 */
export type BasemapOverride = { id: string; type: MapStyleLayer['type']; layout?: { visibility: 'visible' | 'none' }; paint?: Record<string, unknown>; filter?: unknown[] };
export type BasemapMode = { quiet: boolean; names: readonly string[] };

export const QUIET_HIDDEN_LAYERS = ['block', 'park', 'green', 'place-name', 'park-name'] as const;

/** The avenue layers and the street layers they take the look of while marking. */
const AVENUE_AS_STREET = new Map<string, string>([['avenue-edge', 'street-edge'], ['avenue', 'street']]);
const HIDDEN_WHEN_QUIET = new Set<string>(QUIET_HIDDEN_LAYERS);
const NAMES_LAYER = 'street-name';

const layerOf = (layers: readonly MapStyleLayer[], id: string): MapStyleLayer => {
  const found = layers.find((layer) => layer.id === id);
  if (!found) throw new Error(`work map style has no layer ${id}`);
  return found;
};

/**
 * One entry per layer of the style, with its paint in `palette`: the APK keeps the style it opened with and
 * a theme switch only repaints (APK 01/12: a new style put the work's sources back in a random order and
 * dropped these changes). Quiet hides the plan's extras and paints avenues as streets.
 */
export function basemapOverrides(palette: MapPalette, mode: BasemapMode): BasemapOverride[] {
  const { layers } = workMapStyle(palette);
  const visibility = mode.quiet ? 'none' : 'visible';
  return layers.map((layer) => {
    const street = mode.quiet ? AVENUE_AS_STREET.get(layer.id) : undefined;
    const paint = (street ? layerOf(layers, street) : layer).paint;
    return {
      id: layer.id,
      type: layer.type,
      ...(paint ? { paint: { ...paint } } : {}),
      ...(HIDDEN_WHEN_QUIET.has(layer.id) ? { layout: { visibility } as const } : {}),
      ...(layer.id === NAMES_LAYER ? { filter: basemapNameFilter(mode.names) } : {}),
    };
  });
}

import { workMapStyle, type MapPalette, type MapStyleLayer } from './workMapStyle.js';
import { basemapNameFilter } from './workStreetLabels.js';

/**
 * The base map changes a map keeps open, layer by layer (no new style: no reload flash).
 * Marking streets (design ma02) the plan goes quiet: no blocks, parks, green or place and park names,
 * and avenues look like ordinary streets, so the streets being picked are all that stands out.
 * Everywhere, the base map's grey name of our labeled streets is filtered out (they carry our label).
 * The list is the same on every screen, so turning a change off writes the style's own value back.
 * PURE: the web applies it with `setLayoutProperty`/`setPaintProperty`/`setFilter`, the APK with
 * `Layer`s that reuse the style's ids.
 */
export type BasemapOverride = { id: string; type: MapStyleLayer['type']; layout?: { visibility: 'visible' | 'none' }; paint?: Record<string, unknown>; filter?: unknown[] };
export type BasemapMode = { quiet: boolean; names: readonly string[] };

export const QUIET_HIDDEN_LAYERS = ['block', 'park', 'green', 'place-name', 'park-name'] as const;

/** The avenue layers and the street layers they take the look of while marking. */
const AVENUE_AS_STREET: ReadonlyArray<readonly [string, string]> = [['avenue-edge', 'street-edge'], ['avenue', 'street']];

const layerOf = (layers: readonly MapStyleLayer[], id: string): MapStyleLayer => {
  const found = layers.find((layer) => layer.id === id);
  if (!found) throw new Error(`work map style has no layer ${id}`);
  return found;
};

export function basemapOverrides(palette: MapPalette, mode: BasemapMode): BasemapOverride[] {
  const { layers } = workMapStyle(palette);
  const visibility = mode.quiet ? 'none' : 'visible';
  const hidden = QUIET_HIDDEN_LAYERS.map((id) => ({ id, type: layerOf(layers, id).type, layout: { visibility } as const }));
  const avenues = AVENUE_AS_STREET.map(([avenue, street]) => ({ id: avenue, type: 'line' as const, paint: { ...layerOf(layers, mode.quiet ? street : avenue).paint } }));
  return [...hidden, ...avenues, { id: 'street-name', type: 'symbol', filter: basemapNameFilter(mode.names) }];
}

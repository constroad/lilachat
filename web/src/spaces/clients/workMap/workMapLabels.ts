import { useEffect, useMemo, useState } from 'react';
import maplibregl from 'maplibre-gl/dist/maplibre-gl-csp';
import { basemapOverrides, DARK_MAP_PALETTE, LIGHT_MAP_PALETTE, mapScaleLabel, MY_LOCATION_DOT_PAINT, MY_LOCATION_HALO_PAINT, myLocationCollection, STREET_LABEL_FILTER, STREET_LABEL_LAYOUT, STREET_LABEL_MIN_ZOOM, STREET_LABEL_PAINT, STREET_LABEL_SOURCE_BUFFER, STREET_NUMBER_CIRCLE_PAINT, STREET_NUMBER_TEXT_LAYOUT, STREET_NUMBER_TEXT_PAINT, stationMarkCollection, streetNameCollection, streetNamesOf, workMapCollection, type StationMark, type WorkMapLine } from '@lilachat/shared';

export const NAMES = 'work-map-names';
export const NUMBERS = 'work-map-numbers';
export const ME = 'work-map-me';

type SymbolSpec = maplibregl.SymbolLayerSpecification;
type CircleSpec = maplibregl.CircleLayerSpecification;

/**
 * Design ma02 (José 01/12): the work's street names inside their lines, above them and above the base
 * map's names (added on top, they win the collisions), and the number of each street being marked.
 */
export function addStreetNameLayers(map: maplibregl.Map) {
  map.addSource(NAMES, { type: 'geojson', data: workMapCollection([]), buffer: STREET_LABEL_SOURCE_BUFFER });
  map.addLayer({ id: `${NAMES}-text`, type: 'symbol', source: NAMES, minzoom: STREET_LABEL_MIN_ZOOM, filter: STREET_LABEL_FILTER as SymbolSpec['filter'], layout: STREET_LABEL_LAYOUT as SymbolSpec['layout'], paint: STREET_LABEL_PAINT as SymbolSpec['paint'] });
  map.addSource(NUMBERS, { type: 'geojson', data: stationMarkCollection([]) });
  map.addLayer({ id: `${NUMBERS}-dot`, type: 'circle', source: NUMBERS, paint: STREET_NUMBER_CIRCLE_PAINT as CircleSpec['paint'] });
  map.addLayer({ id: `${NUMBERS}-text`, type: 'symbol', source: NUMBERS, layout: STREET_NUMBER_TEXT_LAYOUT as SymbolSpec['layout'], paint: STREET_NUMBER_TEXT_PAINT as SymbolSpec['paint'] });
}

/** Where the phone is: the shared blue dot instead of MapLibre's own (design ma02). */
export function addMyLocationLayers(map: maplibregl.Map) {
  map.addSource(ME, { type: 'geojson', data: myLocationCollection(null) });
  map.addLayer({ id: `${ME}-halo`, type: 'circle', source: ME, paint: MY_LOCATION_HALO_PAINT as CircleSpec['paint'] });
  map.addLayer({ id: `${ME}-dot`, type: 'circle', source: ME, paint: MY_LOCATION_DOT_PAINT as CircleSpec['paint'] });
}

const showMyLocation = (map: maplibregl.Map, lat: number, lng: number) =>
  (map.getSource(ME) as maplibregl.GeoJSONSource | undefined)?.setData(myLocationCollection({ lat, lng }));

/** «Mi ubicación» on every map (José 20/11, mapa-v2: the browser asks only when it is pressed); the dot is the shared one, and while marking the button sits alone at the top right (ma02). */
export function addLocateControl(map: maplibregl.Map, marking: boolean) {
  const locate = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, fitBoundsOptions: { maxZoom: 17 }, showUserLocation: false });
  // MapLibre crosses the icon out only when the browser says the location is denied (or after a denial);
  // allowed or not asked yet it is the plain crosshair, the same rule as `locateIconFor` (José 01/12).
  locate.on('geolocate', (position: GeolocationPosition) => showMyLocation(map, position.coords.latitude, position.coords.longitude));
  map.addControl(locate, marking ? 'top-right' : 'bottom-right');
}

/**
 * MapLibre opens its compact attribution at first and folds it only on the first drag, so the text
 * covered the foot of the map (José 01/12). It starts folded as the info button; a tap still opens it.
 */
export function foldAttribution(map: maplibregl.Map) {
  const fold = () => {
    const box = map.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact');
    if (!box) return;
    box.classList.remove('maplibregl-compact-show');
    map.off('sourcedata', fold);
  };
  map.on('sourcedata', fold);
}

type SourceData = Parameters<maplibregl.GeoJSONSource['setData']>[0];
const setSource = (map: maplibregl.Map, id: string, data: SourceData) => (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(data);

/**
 * Everything a canvas writes over its streets (ma02): our names inside the labeled lines, the marked
 * numbers, the base map changed in place and, while marking, the scale it returns.
 */
export function useStreetLabels(map: maplibregl.Map | null, ready: boolean, input: { dark: boolean; marking: boolean; bare?: WorkMapLine[]; stretches?: WorkMapLine[]; numbers?: StationMark[] }): string {
  const { bare, stretches, numbers } = input;
  const named = useMemo(() => streetNamesOf(bare, stretches), [bare, stretches]);
  useEffect(() => {
    if (ready && map) setSource(map, NAMES, streetNameCollection(named.lines));
  }, [map, ready, named]);
  useEffect(() => {
    if (ready && map) setSource(map, NUMBERS, stationMarkCollection(numbers ?? []));
  }, [map, ready, numbers]);
  useBasemapOverrides(map, ready, { dark: input.dark, quiet: input.marking, names: named.names });
  return useScaleLabel(map, ready, input.marking);
}

/**
 * The base map's own layers changed in place (no new style: no reload flash): quiet while marking,
 * the grey name of our streets filtered out. Runs after the theme repaint, which writes the style back.
 */
function useBasemapOverrides(map: maplibregl.Map | null, ready: boolean, mode: { dark: boolean; quiet: boolean; names: readonly string[] }) {
  const { dark, quiet, names } = mode;
  useEffect(() => {
    if (!ready || !map) return;
    for (const override of basemapOverrides(dark ? DARK_MAP_PALETTE : LIGHT_MAP_PALETTE, { quiet, names })) {
      if (!map.getLayer(override.id)) continue;
      if (override.layout) map.setLayoutProperty(override.id, 'visibility', override.layout.visibility);
      for (const [property, value] of Object.entries(override.paint ?? {})) map.setPaintProperty(override.id, property, value);
      if (override.filter) map.setFilter(override.id, override.filter as maplibregl.FilterSpecification);
    }
  }, [map, ready, dark, quiet, names]);
}

/** «ESC. 1:1500» kept in step with the camera while marking (design ma02). */
function useScaleLabel(map: maplibregl.Map | null, ready: boolean, marking: boolean): string {
  const [label, setLabel] = useState('');
  useEffect(() => {
    if (!ready || !map || !marking) return undefined;
    const update = () => setLabel(mapScaleLabel(map.getZoom(), map.getCenter().lat));
    update();
    map.on('moveend', update);
    return () => {
      map.off('moveend', update);
    };
  }, [map, ready, marking]);
  return label;
}

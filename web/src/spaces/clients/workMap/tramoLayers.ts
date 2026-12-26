import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type maplibregl from 'maplibre-gl/dist/maplibre-gl-csp';
import { boardTramosOf, stationMarkCollection, STATION_TEXT_LAYOUT, STATION_TEXT_PAINT, TRAMO_CAP_FILTER, TRAMO_CAP_LAYOUT, TRAMO_CAP_PAINT, TRAMO_END_FILTER, TRAMO_END_LAYOUTS, TRAMO_FOCUS_PAINT, TRAMO_GLYPH_PAINTS, TRAMO_LABEL_FILTER, TRAMO_LABEL_LAYOUT, TRAMO_LABEL_PAINT, TRAMO_START_FILTER, TRAMO_START_LAYOUTS, tramoEndsCollection, type LayerStreetSummary, type MapTramos, type TramoEnds, type TramoFocus, type WorkMapStreet } from '@lilachat/shared';

const FOCUS = 'work-map-tramo-focus';
const ENDS = 'work-map-tramo-ends';
const STATIONS = 'work-map-tramo-stations';
const NO_ENDS: TramoEnds = { points: [], labels: [], caps: [] };
const NO_ROWS: LayerStreetSummary[] = [];

type SymbolSpec = maplibregl.SymbolLayerSpecification;
type LineSpec = maplibregl.LineLayerSpecification;
type Filter = SymbolSpec['filter'];
type SourceData = Parameters<maplibregl.GeoJSONSource['setData']>[0];

const focusLineOf = (focus: TramoFocus | null): SourceData => ({ type: 'FeatureCollection', features: focus && focus.line.length >= 2 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: focus.line } }] : [] });

/** The picked tramo's glow, under the street names and the done line (pm-05): added before the lines. */
export function addTramoFocusLayer(map: maplibregl.Map, under: string | undefined) {
  map.addSource(FOCUS, { type: 'geojson', data: focusLineOf(null) });
  map.addLayer({ id: `${FOCUS}-line`, type: 'line', source: FOCUS, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: TRAMO_FOCUS_PAINT as LineSpec['paint'] }, under);
}

/**
 * Each tramo's start (circle) and end (square) with a cap across the line and its station (José 26/12, pm-04), and
 * the picked one's stations every 200 m (pm-05). Added after the street names, so the ends always show over them.
 */
export function addTramoEndLayers(map: maplibregl.Map) {
  const [startOuter, startInner] = TRAMO_START_LAYOUTS;
  const [endOuter, endInner] = TRAMO_END_LAYOUTS;
  const [ink, white] = TRAMO_GLYPH_PAINTS;
  map.addSource(ENDS, { type: 'geojson', data: tramoEndsCollection(NO_ENDS) as SourceData });
  map.addLayer({ id: `${ENDS}-cap`, type: 'line', source: ENDS, filter: TRAMO_CAP_FILTER as Filter, layout: TRAMO_CAP_LAYOUT, paint: TRAMO_CAP_PAINT });
  const glyphs: Array<[string, unknown, SymbolSpec['paint'], unknown[]]> = [['end-outer', endOuter, ink, TRAMO_END_FILTER], ['end-inner', endInner, white, TRAMO_END_FILTER], ['start-outer', startOuter, ink, TRAMO_START_FILTER], ['start-inner', startInner, white, TRAMO_START_FILTER]];
  for (const [id, layout, paint, filter] of glyphs) map.addLayer({ id: `${ENDS}-${id}`, type: 'symbol', source: ENDS, filter: filter as Filter, layout: layout as SymbolSpec['layout'], paint });
  map.addLayer({ id: `${ENDS}-label`, type: 'symbol', source: ENDS, filter: TRAMO_LABEL_FILTER as Filter, layout: TRAMO_LABEL_LAYOUT as SymbolSpec['layout'], paint: TRAMO_LABEL_PAINT });
  map.addSource(STATIONS, { type: 'geojson', data: stationMarkCollection([]) });
  map.addLayer({ id: `${STATIONS}-text`, type: 'symbol', source: STATIONS, layout: STATION_TEXT_LAYOUT as SymbolSpec['layout'], paint: STATION_TEXT_PAINT });
}

const setSource = (map: maplibregl.Map, id: string, data: SourceData) => (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(data);

/** The board's tramos for the map it draws (a context, so the lazy canvas needs no new prop); none outside a board. */
export const MapTramosContext = createContext<MapTramos | null>(null);

/** Keeps the three sources in step with the board's tramos once the map is ready. */
export function useTramoData(map: maplibregl.Map | null, ready: boolean) {
  const tramos = useContext(MapTramosContext);
  useEffect(() => {
    if (!ready || !map) return;
    setSource(map, ENDS, tramoEndsCollection(tramos?.ends ?? NO_ENDS) as SourceData);
    setSource(map, FOCUS, focusLineOf(tramos?.focus ?? null));
    setSource(map, STATIONS, stationMarkCollection(tramos?.focus?.stations ?? []));
  }, [map, ready, tramos]);
}

/** The board's tramos (José 26/12, pm-04/pm-05) and the one picked in the sheet; the rules live in `boardTramosOf`. */
export function useBoardTramos(streets: WorkMapStreet[], shownIds: string[], rows: LayerStreetSummary[] | undefined) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const board = useMemo(() => boardTramosOf(streets, shownIds, rows ?? NO_ROWS, pickedId), [streets, shownIds, rows, pickedId]);
  return { ...board, pick: setPickedId, clear: () => setPickedId(null) };
}

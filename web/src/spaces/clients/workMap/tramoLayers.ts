import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type maplibregl from 'maplibre-gl/dist/maplibre-gl-csp';
import { boardTramosOf, stationMarkCollection, STATION_TEXT_LAYOUT, STATION_TEXT_PAINT, TRAMO_CAP_FILTER, TRAMO_CAP_LAYOUT, TRAMO_CAP_PAINT, TRAMO_END_FILTER, TRAMO_END_LAYOUTS, TRAMO_FOCUS_PAINT, TRAMO_GLYPH_PAINTS, TRAMO_LABEL_FILTER, TRAMO_LABEL_LAYOUT, TRAMO_LABEL_PAINT, TRAMO_SHARED_START_FILTER, TRAMO_SHARED_START_PAINT, TRAMO_START_FILTER, TRAMO_START_PAINT, tramoEndsCollection, type LayerStreetSummary, type MapTramos, type TramoEnds, type TramoFocus, type WorkMapStreet } from '@lilachat/shared';

const FOCUS = 'work-map-tramo-focus';
const ENDS = 'work-map-tramo-ends';
const STATIONS = 'work-map-tramo-stations';
const NO_ENDS: TramoEnds = { points: [], labels: [], caps: [] };
const NO_ROWS: LayerStreetSummary[] = [];

type SymbolSpec = maplibregl.SymbolLayerSpecification;
type LineSpec = maplibregl.LineLayerSpecification;
type CircleSpec = maplibregl.CircleLayerSpecification;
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
  const [endOuter, endInner] = TRAMO_END_LAYOUTS;
  const [ink, white] = TRAMO_GLYPH_PAINTS;
  map.addSource(ENDS, { type: 'geojson', data: tramoEndsCollection(NO_ENDS) as SourceData });
  map.addLayer({ id: `${ENDS}-cap`, type: 'line', source: ENDS, filter: TRAMO_CAP_FILTER as Filter, layout: TRAMO_CAP_LAYOUT, paint: TRAMO_CAP_PAINT });
  map.addLayer({ id: `${ENDS}-end-outer`, type: 'symbol', source: ENDS, filter: TRAMO_END_FILTER as Filter, layout: endOuter as SymbolSpec['layout'], paint: ink });
  map.addLayer({ id: `${ENDS}-end-inner`, type: 'symbol', source: ENDS, filter: TRAMO_END_FILTER as Filter, layout: endInner as SymbolSpec['layout'], paint: white });
  map.addLayer({ id: `${ENDS}-start`, type: 'circle', source: ENDS, filter: TRAMO_START_FILTER as Filter, paint: TRAMO_START_PAINT });
  map.addLayer({ id: `${ENDS}-start-shared`, type: 'circle', source: ENDS, filter: TRAMO_SHARED_START_FILTER as Filter, paint: TRAMO_SHARED_START_PAINT as CircleSpec['paint'] });
  map.addLayer({ id: `${ENDS}-label`, type: 'symbol', source: ENDS, filter: TRAMO_LABEL_FILTER as Filter, layout: TRAMO_LABEL_LAYOUT as SymbolSpec['layout'], paint: TRAMO_LABEL_PAINT });
  map.addSource(STATIONS, { type: 'geojson', data: stationMarkCollection([]) });
  map.addLayer({ id: `${STATIONS}-text`, type: 'symbol', source: STATIONS, layout: STATION_TEXT_LAYOUT as SymbolSpec['layout'], paint: STATION_TEXT_PAINT });
}

const setSource = (map: maplibregl.Map, id: string, data: SourceData) => (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(data);

/** The board's tramos for the map it draws, and how tall the phone's sheet stands over it (a context, so the lazy canvas needs no new prop). */
export type CanvasTramos = MapTramos & { sheetPx: number };
export const MapTramosContext = createContext<CanvasTramos | null>(null);

const FRAME_EDGE_PX = 56;
/** The layer chips float over the top of the map. */
const FRAME_TOP_PX = 80;
const FRAME_MIN_ROOM_PX = 160;
const FRAME_MAX_ZOOM = 17;
const FRAME_MS = 600;

/** Keeps the three sources in step with the board's tramos once the map is ready; a picked tramo is framed above the sheet. */
export function useTramoData(map: maplibregl.Map | null, ready: boolean) {
  const tramos = useContext(MapTramosContext);
  const focus = tramos?.focus ?? null;
  useEffect(() => {
    if (!ready || !map) return;
    setSource(map, ENDS, tramoEndsCollection(tramos?.ends ?? NO_ENDS) as SourceData);
    setSource(map, FOCUS, focusLineOf(focus));
    setSource(map, STATIONS, stationMarkCollection(focus?.stations ?? []));
  }, [map, ready, tramos?.ends, focus]);
  const sheetPx = tramos?.sheetPx ?? 0;
  useEffect(() => {
    if (!ready || !map || !focus) return;
    // A tall sheet leaves at least this much map for the tramo: MapLibre refuses a frame with no room.
    const bottom = Math.min(FRAME_EDGE_PX + sheetPx, map.getContainer().clientHeight - FRAME_TOP_PX - FRAME_MIN_ROOM_PX);
    map.fitBounds(focus.frame, { padding: { top: FRAME_TOP_PX, left: FRAME_EDGE_PX, right: FRAME_EDGE_PX, bottom: Math.max(FRAME_EDGE_PX, bottom) }, maxZoom: FRAME_MAX_ZOOM, duration: FRAME_MS });
    // Only a new pick frames again: the sheet growing under it must not move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, ready, focus?.frame]);
}

/** The board's tramos (José 26/12, pm-04/pm-05) and the one picked in the sheet; the rules live in `boardTramosOf`. */
export function useBoardTramos(streets: WorkMapStreet[], shownIds: string[], rows: LayerStreetSummary[] | undefined) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const board = useMemo(() => boardTramosOf(streets, shownIds, rows ?? NO_ROWS, pickedId), [streets, shownIds, rows, pickedId]);
  return { ...board, pick: setPickedId, clear: () => setPickedId(null) };
}

import { createContext, useContext, useEffect, useMemo, useState, type RefObject } from 'react';
import { useWindowDimensions } from 'react-native';
import { GeoJSONSource, Layer, type CameraRef } from '@maplibre/maplibre-react-native';
import { STATION_TEXT_LAYOUT, STATION_TEXT_PAINT, TRAMO_CAP_FILTER, TRAMO_CAP_LAYOUT, TRAMO_CAP_PAINT, TRAMO_END_FILTER, TRAMO_END_LAYOUTS, TRAMO_FOCUS_PAINT, TRAMO_GLYPH_PAINTS, TRAMO_JOINT_FILTER, TRAMO_JOINT_PAINT, TRAMO_LABEL_FILTER, TRAMO_LABEL_LAYOUT, TRAMO_LABEL_PAINT, TRAMO_START_FILTER, TRAMO_START_PAINT, WORK_MAP_LABELS_LAYER, boardTramosOf, stationMarkCollection, tramoEndsCollection, type LayerStreetSummary, type MapTramos, type TramoEnds, type TramoFocus, type WorkMapStreet } from '@lilachat/shared';

const NO_ROWS: LayerStreetSummary[] = [];
const NO_ENDS: TramoEnds = { points: [], labels: [], caps: [] };

/** The board's tramos (José 26/12, pm-04/pm-05) and the one picked in the sheet; the rules live in `boardTramosOf`. */
export function useMapTramos(streets: WorkMapStreet[], shownIds: string[], rows: LayerStreetSummary[] | undefined) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const board = useMemo(() => boardTramosOf(streets, shownIds, rows ?? NO_ROWS, pickedId), [streets, shownIds, rows, pickedId]);
  return { ...board, pick: setPickedId, clear: () => setPickedId(null) };
}

/**
 * The board's tramos for every map it draws (the board's and the full one): a context, so the map surface draws them
 * without one more prop. Without a board around, nothing is drawn.
 */
export type SurfaceTramos = MapTramos & { /** How tall the phone's sheet stands over the map: a picked tramo is framed above it. */ sheetPx: number };
export const MapTramosContext = createContext<SurfaceTramos | null>(null);

const FRAME_EDGE = 48;
/** Over the sheet's edge the tramo needs less room than on the open sides. */
const FRAME_OVER_SHEET = 24;
/** The layer chips float over the top of the map. */
const FRAME_TOP = 80;
/** A tall sheet still leaves this much map for the tramo. */
const FRAME_MIN_ROOM = 160;
const FRAME_MS = 600;

/** A tramo picked in the sheet is framed above the sheet (pm-05): a new pick, or the sheet settling lower, moves the map. */
export function useTramoFrame(camera: RefObject<CameraRef | null>) {
  const tramos = useContext(MapTramosContext);
  const { height } = useWindowDimensions();
  const frame = tramos?.focus?.frame;
  const sheetPx = tramos?.sheetPx ?? 0;
  const bottom = Math.max(FRAME_EDGE, Math.min(FRAME_OVER_SHEET + sheetPx, height - FRAME_TOP - FRAME_MIN_ROOM));
  useEffect(() => {
    if (!frame) return;
    camera.current?.fitBounds([...frame[0], ...frame[1]], { padding: { top: FRAME_TOP, right: FRAME_EDGE, bottom, left: FRAME_EDGE }, duration: FRAME_MS });
  }, [frame, bottom]);
}

const NO_FOCUS_LINE = { type: 'FeatureCollection' as const, features: [] };
const focusLineOf = (focus: TramoFocus | null) => (focus && focus.line.length >= 2 ? { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: focus.line } }] } : NO_FOCUS_LINE);

/** The picked tramo's glow, under the street names and the done line (pm-05). Mounted before the lines. */
export function TramoFocusLine() {
  const tramos = useContext(MapTramosContext);
  const focus = tramos?.focus ?? null;
  const line = useMemo(() => focusLineOf(focus), [focus]);
  if (!tramos) return null;
  return (
    <GeoJSONSource id="work-map-tramo-focus" data={line}>
      <Layer id="work-map-tramo-focus-line" type="line" beforeId={WORK_MAP_LABELS_LAYER} layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={TRAMO_FOCUS_PAINT} />
    </GeoJSONSource>
  );
}

/**
 * Each tramo's start (circle) and end (square) with a cap across the line and its station (pm-04), and the picked
 * one's stations every 200 m (pm-05). Mounted after the street names, so the ends always show over them; the
 * stations go under the ends, so a square hides a station label that would sit on it.
 */
export function TramoEndLayers() {
  const tramos = useContext(MapTramosContext);
  const [endOuter, endInner] = TRAMO_END_LAYOUTS;
  const [ink, white] = TRAMO_GLYPH_PAINTS;
  const ends = useMemo(() => tramoEndsCollection(tramos?.ends ?? NO_ENDS), [tramos?.ends]);
  const stations = useMemo(() => stationMarkCollection(tramos?.focus?.stations ?? []), [tramos?.focus]);
  if (!tramos) return null;
  return (
    <>
      <GeoJSONSource id="work-map-tramo-stations" data={stations}>
        <Layer id="work-map-tramo-station-text" type="symbol" layout={STATION_TEXT_LAYOUT as never} paint={STATION_TEXT_PAINT} />
      </GeoJSONSource>
      <GeoJSONSource id="work-map-tramo-ends" data={ends as never}>
        <Layer id="work-map-tramo-cap" type="line" filter={TRAMO_CAP_FILTER as never} layout={TRAMO_CAP_LAYOUT} paint={TRAMO_CAP_PAINT} />
        <Layer id="work-map-tramo-end-outer" type="symbol" filter={TRAMO_END_FILTER as never} layout={endOuter as never} paint={ink} />
        <Layer id="work-map-tramo-end-inner" type="symbol" filter={TRAMO_END_FILTER as never} layout={endInner as never} paint={white} />
        <Layer id="work-map-tramo-joint" type="circle" filter={TRAMO_JOINT_FILTER as never} paint={TRAMO_JOINT_PAINT} />
        <Layer id="work-map-tramo-start" type="circle" filter={TRAMO_START_FILTER as never} paint={TRAMO_START_PAINT} />
        <Layer id="work-map-tramo-label" type="symbol" filter={TRAMO_LABEL_FILTER as never} layout={TRAMO_LABEL_LAYOUT as never} paint={TRAMO_LABEL_PAINT} />
      </GeoJSONSource>
    </>
  );
}

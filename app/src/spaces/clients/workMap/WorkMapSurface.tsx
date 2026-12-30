import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Text, View } from 'react-native';
import { Camera, GeoJSONSource, Images, Layer, Map as MapSurface, VectorSource, ViewAnnotation, type CameraRef, type MapRef, type StyleSpecification, type VectorSourceRef } from '@maplibre/maplibre-react-native';
import { MapControls } from './MapControls';
import { MapLoading } from './MapFloating';
import { useScaleChip, WorkStreetNames } from './WorkMapLabels';
import { TramoEndLayers, TramoFocusLine, useTramoFrame } from './TramoLayers';
import { FollowLayers, useFieldFollow } from './FieldFollow';
import { MARK_IMAGES } from './markImages';
import type { FollowFix } from './useFollowMe';
import { useWorkMapStyle } from './useOfflineMap';
import { useTema } from '../../../ui/tema';
import { OBSERVATION_PIN_PAINT, observationMapCollection, type MapPick, type WorkMapObservation, MARK_CHIP_PAINT, MARK_FILL_PAINT, MARK_GLYPH_LAYOUT, MARK_LINE_PAINT, MARK_TEXT_LAYOUT, MARK_TEXT_PAINT, mapMarkCollection, type WorkMapMark, PLACE_ZOOM, type MapFrame, dischargePinCollection, tapBox, tapTolerancePx, LAYER_BASE_PAINT, lineCasingPaint, LAYER_LABEL_LAYOUT, LAYER_LABEL_PAINT, LAYER_PLANNED_PAINT, LAYER_DONE_PAINT, WORK_MAP_LABELS_LAYER, WORK_MAP_STRETCH_PAINT, STATION_MIN_ZOOM, workMapCollection, type BasemapFeatureLike, type DischargePin, type StreetEnd, type StreetHandle, type TapFeatures, type WorkMapLine, type WorkMapPoint, type WorkMapView , NAMED_ROAD_LAYER, STATION_TEXT_LAYOUT, STATION_TEXT_PAINT, stationMarkCollection, type StationMark, MY_LOCATION_DOT_PAINT, MY_LOCATION_HALO_PAINT, myLocationCollection, type LocatedPoint, type MapStyle, type WorkMapStreet, linkEndsFrame, type RoadProbe } from '@lilachat/shared';

const LINE_ENDS = { 'line-cap': 'round', 'line-join': 'round' } as const;
/** Our lines under the street names (José 28/11: «el nombre de la calle siempre por encima»). */
const UNDER_NAMES = WORK_MAP_LABELS_LAYER;
const EDGE = { top: 48, right: 48, bottom: 48, left: 48 };
/** The style's own font: OpenFreeMap serves it, the street names use it. */
const PIN_FONT = ['Noto Sans Bold'];
const NO_STATIONS: StationMark[] = [];
const NO_PINS: DischargePin[] = [];
const NO_LINES: WorkMapLine[] = [];
const NO_MARKS: WorkMapMark[] = [];
const NO_OBSERVATIONS: WorkMapObservation[] = [];

type PressEvent = { nativeEvent: { features: Array<{ properties?: Record<string, unknown> | null }> } };
/** A press on a layer of drawings or observations names what was pressed. */
const pickPress = (kind: MapPick['kind'], onPick?: (pick: MapPick) => void) => (onPick ? (event: PressEvent) => {
  const id = event.nativeEvent.features[0]?.properties?.id;
  if (typeof id === 'string') onPick({ kind, id });
} : undefined);
/** Close enough to tell one side of the street from the other while drawing (o-02). */
const DRAW_ZOOM = 17;
const PLACEHOLDER_MAX_MS = 15_000;
/** The «dónde estoy» chip sits at the foot, level with the zoom buttons. */
const CHIP_BOTTOM = 16;
/** Clear of the zoom and «Seguirme» column at the right (12 + 44 + 8): the chip gets a definite width to wrap in (E2E 30/12: cut at the foot). */
const CHIP_RIGHT = 64;

/**
 * The streets of the work over a literal map (José 06/11). `moves` is off inside the detail, whose
 * scroll would fight the finger; the full map moves. Texture: a surface view ignores rounded corners.
 */
/** A road of the tiles carries its `class`; boundaries and the work's own lines do not. */
const isTileRoad = (feature: BasemapFeatureLike): boolean => typeof feature?.properties?.class === 'string';

/**
 * The named roads of the loaded tiles, like the web (APK 01/12: «Jirón Lima» came in with no name).
 * The labels drawn are only some of them: a name that gave way to another label, or drawn a few blocks
 * from the tap, left the street nameless. The drawn labels stay as the fallback.
 */
async function namedRoads(map: MapRef, tiles: VectorSourceRef | null): Promise<unknown[]> {
  const fromTiles = await (tiles?.querySourceFeatures({ sourceLayer: NAMED_ROAD_LAYER }) ?? Promise.resolve([])).catch(() => []);
  return fromTiles.length ? fromTiles : map.queryRenderedFeatures();
}

/** The roads at a tap (audit 07/11): what is drawn under the finger, and the named roads around it. */
async function roadsAt(map: MapRef | null, tiles: VectorSourceRef | null, point: [number, number], tap: WorkMapPoint): Promise<TapFeatures> {
  if (!map) return { underFinger: [], nearby: [], tap };

  const [x, y] = point;
  const [under, named] = await Promise.all([map.queryRenderedFeatures(tapBox({ x, y }, tapTolerancePx(true))), namedRoads(map, tiles)]);
  const roads = (features: unknown[]) => (features as BasemapFeatureLike[]).filter(isTileRoad);
  return { underFinger: roads(under), nearby: roads(named).filter((feature) => typeof feature.properties?.name === 'string'), tap };
}

const NO_HANDLES: StreetHandle[] = [];
/** The native map gives no «idle» to wait on: the jump and the tiles get this long before the roads are read. */
const PROBE_SETTLE_MS = 2000;

/** «Pegar enlaces» (José 30/12): frames the pasted points, then reads the roads under each, as a tap would. */
function useRoadProbe(map: RefObject<MapRef | null>, tiles: RefObject<VectorSourceRef | null>, camera: RefObject<CameraRef | null>, probe: RoadProbe | null | undefined) {
  useEffect(() => {
    if (!probe?.points.length) return undefined;
    let live = true;
    const frame = linkEndsFrame(probe.points[0]!, probe.points.at(-1)!);
    camera.current?.fitBounds([...frame[0], ...frame[1]], { padding: EDGE, duration: 0 });
    const read = async (point: WorkMapPoint): Promise<TapFeatures> => {
      const none = { underFinger: [], nearby: [], tap: point };
      const at = await map.current?.project([point.lng, point.lat]).catch(() => null);
      return at ? roadsAt(map.current, tiles.current, at, point).catch(() => none) : none;
    };
    const timer = setTimeout(() => void Promise.all(probe.points.map(read)).then((roads) => { if (live) probe.onRoads(roads); }), PROBE_SETTLE_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [map, tiles, camera, probe]);
}

/** A draggable end of a picked street (José 08/11): a ring with its chainage under it. */
function EndHandle(props: { handle: StreetHandle; onDrop?: (handle: StreetEnd, point: WorkMapPoint) => void }) {
  const { handle } = props;
  return (
    <ViewAnnotation id={`extremo-${handle.handle}`} lngLat={[handle.point.lng, handle.point.lat]} anchor="top" offset={[0, -16]} draggable onDragEnd={(event) => { const [lng, lat] = event.nativeEvent.lngLat; props.onDrop?.(handle.handle, { lat, lng }); }}>
      <View testID={`editor-extremo-${handle.handle}`} className="items-center">
        <View className="h-8 w-8 rounded-full border-4 border-primary bg-surface" />
        <Text className="mt-0.5 rounded-md bg-surface px-1.5 font-mono text-[11px] font-bold text-on-surface">{handle.label}</Text>
      </View>
    </ViewAnnotation>
  );
}

/**
 * «0+000» only zoomed in (José 28/11: they covered every street) and the layer's «42 %» beside each street (ma01).
 * Mounted before the street names, so the names are placed first and a station never sits on one.
 */
function StationLayers(props: { stations?: StationMark[]; labels?: StationMark[] }) {
  return (
    <>
      <GeoJSONSource id="work-map-stations" data={stationMarkCollection(props.stations ?? NO_STATIONS)}>
        <Layer id="work-map-station-text" type="symbol" minzoom={STATION_MIN_ZOOM} layout={STATION_TEXT_LAYOUT as never} paint={STATION_TEXT_PAINT} />
      </GeoJSONSource>
      <GeoJSONSource id="work-map-layer-labels" data={stationMarkCollection(props.labels ?? NO_STATIONS)}>
        <Layer id="work-map-layer-label" type="symbol" layout={LAYER_LABEL_LAYOUT as never} paint={LAYER_LABEL_PAINT} />
      </GeoJSONSource>
    </>
  );
}

const PIN_IMAGES = { 'pin-photo': require('../../../../assets/map/camera.png') as number, 'pin-video': require('../../../../assets/map/video.png') as number, ...MARK_IMAGES };

/** The photo spots as a source: their icon, how many they hold and the color of where they are. */
const iconPinCollection = (pins: DischargePin[]) => {
  const base = dischargePinCollection(pins.filter((pin) => pin.icon).map((pin) => ({ ...pin, icon: undefined })));
  const icons = new Map(pins.map((pin) => [pin.id, pin.icon]));
  // A photo is filled with its day's color (José 09/11); one off the work keeps its red.
  const fills = new Map(pins.flatMap((pin) => (pin.dayColor && !pin.outside ? [[pin.id, pin.dayColor] as const] : [])));
  return { ...base, features: base.features.map((feature) => ({ ...feature, properties: { ...feature.properties, color: fills.get(feature.properties.id) ?? feature.properties.color, icon: `pin-${icons.get(feature.properties.id) ?? 'photo'}` } })) };
};

/** The base map's source as the style has it: its TileJSON online, the pack's own tiles with no signal. */
const tileSourceOf = (source: MapStyle['sources'][string]) => (source.url ? { url: source.url } : { tiles: source.tiles, maxzoom: source.maxzoom });

/** Where the map opens: a list item's place, the work's box, the phone's place while drawing, or the default. */
function MapCamera(props: { camera: RefObject<CameraRef | null>; startAt?: WorkMapPoint | null; corners: WorkMapView['bounds']; near?: WorkMapPoint | null }) {
  const { camera, startAt, corners, near } = props;
  if (startAt) return <Camera ref={camera} center={[startAt.lng, startAt.lat]} zoom={PLACE_ZOOM} duration={0} />;
  if (corners) return <Camera ref={camera} bounds={[...corners[0], ...corners[1]]} padding={EDGE} duration={0} />;
  if (near) return <Camera ref={camera} center={[near.lng, near.lat]} zoom={DRAW_ZOOM} duration={0} />;
  return <Camera ref={camera} />;
}

/** The work's own lines and Portal's drawings, under the street names. */
function WorkLineSources(props: { view: WorkMapView; marks?: readonly WorkMapMark[]; bare?: WorkMapLine[]; stretches?: WorkMapLine[]; onPick?: (pick: MapPick) => void }) {
  const { view } = props;
  return (
    <>
      {/* Portal's drawings (gibas, manholes…) under the streets' lines, in Portal's croquis colors (José 19/11). */}
      <GeoJSONSource id="work-map-marks" data={mapMarkCollection(props.marks ?? NO_MARKS)} onPress={pickPress('mark', props.onPick)}>
        <Layer id="work-map-marks-fill" type="fill" beforeId={UNDER_NAMES} filter={['==', ['geometry-type'], 'Polygon']} paint={MARK_FILL_PAINT as never} />
        <Layer id="work-map-marks-line" type="line" beforeId={UNDER_NAMES} filter={['!=', ['geometry-type'], 'Point']} layout={LINE_ENDS} paint={MARK_LINE_PAINT as never} />
        <Layer id="work-map-marks-dot" type="circle" filter={['==', ['geometry-type'], 'Point']} paint={MARK_CHIP_PAINT as never} />
        <Layer id="work-map-marks-glyph" type="symbol" filter={['==', ['geometry-type'], 'Point']} layout={MARK_GLYPH_LAYOUT as never} />
        <Layer id="work-map-marks-text" type="symbol" layout={MARK_TEXT_LAYOUT as never} paint={MARK_TEXT_PAINT} />
      </GeoJSONSource>
      <GeoJSONSource id="work-map-bare" data={workMapCollection(props.bare ?? NO_LINES)}>
        <Layer id="work-map-bare-line" type="line" beforeId={UNDER_NAMES} layout={LINE_ENDS} paint={LAYER_BASE_PAINT as never} />
      </GeoJSONSource>
      <GeoJSONSource id="work-map-planned" data={workMapCollection(view.planned)}>
        {/* A light rim under a near-black layer, so it reads on the dark map (José 28/11). */}
        <Layer id="work-map-planned-casing" type="line" beforeId={UNDER_NAMES} layout={LINE_ENDS} paint={lineCasingPaint(LAYER_PLANNED_PAINT['line-width']) as never} />
        <Layer id="work-map-planned-line" type="line" beforeId={UNDER_NAMES} layout={LINE_ENDS} paint={LAYER_PLANNED_PAINT as never} />
      </GeoJSONSource>
      <TramoFocusLine />
      {/* Suggested and waiting stretches under the done line: the chosen work's color stays on top (José 09/11). */}
      <GeoJSONSource id="work-map-stretch" data={workMapCollection(props.stretches ?? NO_LINES)}>
        <Layer id="work-map-stretch-line" type="line" beforeId={UNDER_NAMES} layout={LINE_ENDS} paint={WORK_MAP_STRETCH_PAINT as never} />
      </GeoJSONSource>
      <GeoJSONSource id="work-map-done" data={workMapCollection(view.done)}>
        <Layer id="work-map-done-casing" type="line" beforeId={UNDER_NAMES} layout={LINE_ENDS} paint={lineCasingPaint(LAYER_DONE_PAINT['line-width']) as never} />
        <Layer id="work-map-done-line" type="line" beforeId={UNDER_NAMES} layout={LINE_ENDS} paint={LAYER_DONE_PAINT as never} />
      </GeoJSONSource>
    </>
  );
}

/** A pin's id, from a press on one of the pin layers. */
const pinPress = (onPin?: (id: string) => void) => (onPin ? (event: PressEvent) => {
  const id = event.nativeEvent.features[0]?.properties?.id;
  if (typeof id === 'string') onPin(id);
} : undefined);

/** The units' numbered pins and the photo spots with their camera (José 09/11). */
function PinSources(props: { pins?: DischargePin[]; onPin?: (id: string) => void }) {
  const press = pinPress(props.onPin);
  return (
    <>
      <GeoJSONSource id="work-map-pins" data={dischargePinCollection(props.pins ?? NO_PINS)} onPress={press}>
        {/* The day's color as a ring when the work has several days (José 09/11). */}
        <Layer id="work-map-pin-dot" type="circle" paint={{ 'circle-color': ['get', 'color'], 'circle-radius': 11, 'circle-stroke-color': ['get', 'ring'], 'circle-stroke-width': ['get', 'ringWidth'] }} />
        <Layer id="work-map-pin-number" type="symbol" layout={{ 'text-field': ['get', 'label'], 'text-font': PIN_FONT, 'text-size': 12, 'text-allow-overlap': true }} paint={{ 'text-color': '#ffffff' }} />
        {/* The unit's plate under its number (José 09/11): which unit was where. */}
        <Layer id="work-map-pin-plate" type="symbol" layout={{ 'text-field': ['get', 'caption'], 'text-font': PIN_FONT, 'text-size': 11, 'text-offset': [0, 1.7], 'text-allow-overlap': true }} paint={{ 'text-color': '#111827', 'text-halo-color': '#ffffff', 'text-halo-width': 2 }} />
      </GeoJSONSource>
      {/* Photo spots (José 09/11: a camera, not a bare number). Drawn by the map itself: a view over
          the map does not take taps on Android, a layer does. */}
      <Images images={PIN_IMAGES} />
      <GeoJSONSource id="work-map-icon-pins" data={iconPinCollection(props.pins ?? NO_PINS)} onPress={press}>
        <Layer id="work-map-icon-pin-dot" type="circle" paint={{ 'circle-color': ['get', 'color'], 'circle-radius': 17, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 }} />
        <Layer id="work-map-icon-pin-glyph" type="symbol" layout={{ 'icon-image': ['get', 'icon'], 'icon-size': 0.5, 'icon-allow-overlap': true }} />
        <Layer id="work-map-icon-pin-badge" type="circle" paint={{ 'circle-color': '#ffffff', 'circle-radius': 8, 'circle-translate': [14, -14] }} />
        <Layer id="work-map-icon-pin-count" type="symbol" layout={{ 'text-field': ['get', 'label'], 'text-font': PIN_FONT, 'text-size': 10, 'text-offset': [1.4, -1.4], 'text-allow-overlap': true }} paint={{ 'text-color': '#6d28d9' }} />
      </GeoJSONSource>
    </>
  );
}

/** `onTap` draws a street (o-02): each tap is a bend. `near` frames where the phone is when there is nothing drawn yet. */
export function WorkMapSurface(props: { view: WorkMapView; moves: boolean; /** The selected layer's «42 %» beside each street (design ma01). */ labels?: StationMark[]; pins?: DischargePin[]; stretches?: WorkMapLine[]; /** «0+100» on the road (audit item 10). */ stations?: StationMark[]; /** The part of a street without a stretch (audit item 15). */ bare?: WorkMapLine[]; onTap?: (point: WorkMapPoint, roads: TapFeatures, zoom?: number) => void; near?: WorkMapPoint | null; /** Draggable ends of a picked street (José 08/11). */ handles?: StreetHandle[]; onHandleDrop?: (handle: StreetEnd, point: WorkMapPoint) => void; /** A tap on a pin (the «Fotos» layer, José 08/11). */ onPin?: (id: string) => void; /** A place found by the search: the map flies there (José 08/11). */ focus?: WorkMapPoint | null; /** A street just picked whole: the map shows both of its ends. */ frame?: MapFrame | null; /** Room for the system bar under a full-screen map. */ controlsInset?: number; /** Portal's drawings (José 19/11). */ marks?: readonly WorkMapMark[]; /** Portal's observations, as pins (José 19/11). */ observations?: readonly WorkMapObservation[]; /** A tap on a drawing or an observation: its card. */ onPick?: (pick: MapPick) => void; /** Where the map opens when a list item opened it. */ startAt?: WorkMapPoint | null; /** The number of each street being marked, at its start (ma02). */ numbers?: StationMark[]; /** «Marcar calles» (ma02): quiet base map, scale chip and «Mi ubicación» at the top right. */ marking?: boolean; /** José 30/12, the work map in the field: «Seguirme» and where she is on these tramos. */ follow?: readonly WorkMapStreet[]; /** «Recorrido» (José 30/12): it opens already following her. */ followFirst?: boolean; /** Over the «dónde estoy» chip, with her live fix («Marcar aquí»). */ foot?: (fix: FollowFix | null) => ReactNode; /** «Pegar enlaces»: the roads under these points, read once the map shows them. */ probe?: RoadProbe | null }) {
  const { view, moves } = props;
  const map = useRef<MapRef>(null);
  const tiles = useRef<VectorSourceRef>(null);
  const { oscuro } = useTema();
  // The style the map opened with stays: a new one on a theme switch put our sources back in a random
  // order and dropped the base map changes (APK 01/12). The theme is repainted by `WorkStreetNames`. With no signal
  // and a pack on the phone it reads the pack's own tiles (José 30/12); null for the instant that takes to decide.
  const style = useWorkMapStyle(oscuro);
  const [tilesId, tilesSource] = style ? Object.entries(style.sources)[0] ?? [] : [];
  const camera = useRef<CameraRef>(null);
  useTramoFrame(camera);
  const field = useFieldFollow({ enabled: Boolean(props.follow), streets: props.follow, camera, startFollowing: props.followFirst });
  const [me, setMe] = useState<LocatedPoint | null>(null);
  const scale = useScaleChip(Boolean(props.marking));
  // The map takes seconds to draw on a slow phone (20-30 s on the emulator): a placeholder until then, never a blank panel.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    // Offline the map may never report it finished: the placeholder never stays longer than this.
    const timer = setTimeout(() => setDrawn(true), PLACEHOLDER_MAX_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (props.focus) camera.current?.flyTo({ center: [props.focus.lng, props.focus.lat], zoom: PLACE_ZOOM, duration: 600 });
  }, [props.focus]);
  useEffect(() => {
    if (props.frame) camera.current?.fitBounds([...props.frame[0], ...props.frame[1]], { padding: EDGE, duration: 600 });
  }, [props.frame]);
  useRoadProbe(map, tiles, camera, props.probe);
  const press = async (lngLat: [number, number], point: [number, number]) => {
    const tap = { lat: lngLat[1], lng: lngLat[0] };
    const [roads, zoom] = await Promise.all([roadsAt(map.current, tiles.current, point, tap).catch(() => ({ underFinger: [], nearby: [], tap })), map.current?.getZoom().catch(() => undefined)]);
    props.onTap?.(tap, roads, zoom);
  };
  const corners = view.bounds;
  if (!style) return <View style={{ flex: 1 }}><MapLoading /></View>;
  const inset = props.controlsInset ?? 0;
  const dot = field.fix?.point ?? me;
  return (
    <View style={{ flex: 1 }}>
    <MapSurface ref={map} testID="mapa-lienzo" style={{ flex: 1 }} mapStyle={style as unknown as StyleSpecification} androidView="texture" logo={false} compass={false} attribution attributionPosition={{ bottom: 8 + inset, left: 8 }} onDidFinishLoadingMap={() => setDrawn(true)} onDidFailLoadingMap={() => setDrawn(true)} dragPan={moves} touchZoom={moves} doubleTapZoom={moves} doubleTapHoldZoom={moves} touchRotate={false} touchPitch={false} onPress={props.onTap ? (event) => void press(event.nativeEvent.lngLat as [number, number], event.nativeEvent.point as [number, number]) : undefined} onRegionDidChange={scale.onRegion} onRegionWillChange={field.onRegionWillChange}>
      <MapCamera camera={camera} startAt={props.startAt} corners={corners} near={props.near} />
      <WorkLineSources view={view} marks={props.marks} bare={props.bare} stretches={props.stretches} onPick={props.onPick} />
      {tilesId && tilesSource ? <VectorSource ref={tiles} id={tilesId} {...tileSourceOf(tilesSource)} /> : null}
      <StationLayers stations={props.stations} labels={props.labels} />
      <WorkStreetNames dark={oscuro} marking={Boolean(props.marking)} bare={props.bare} stretches={props.stretches} numbers={props.numbers} />
      <TramoEndLayers />
      <GeoJSONSource id="work-map-observations" data={observationMapCollection(props.observations ?? NO_OBSERVATIONS)} onPress={pickPress('observation', props.onPick)}>
        <Layer id="work-map-observation-pin" type="circle" paint={OBSERVATION_PIN_PAINT as never} />
      </GeoJSONSource>
      <PinSources pins={props.pins} onPin={props.onPin} />
      {/* Where the phone is, once «Mi ubicación» found it (José 27/11). */}
      <FollowLayers fix={field.fix} />
      <GeoJSONSource id="work-map-me" data={myLocationCollection(dot)}>
        <Layer id="work-map-me-halo" type="circle" paint={MY_LOCATION_HALO_PAINT} />
        <Layer id="work-map-me-dot" type="circle" paint={MY_LOCATION_DOT_PAINT} />
      </GeoJSONSource>
      {(props.handles ?? NO_HANDLES).map((handle) => <EndHandle key={handle.key} handle={handle} onDrop={props.onHandleDrop} />)}
    </MapSurface>
    {drawn ? null : <MapLoading />}
    {scale.chip}
    {field.chip || props.foot ? <View pointerEvents="box-none" className="absolute left-3 items-start gap-2" style={{ bottom: CHIP_BOTTOM + inset, right: CHIP_RIGHT }}>{props.foot?.(field.fix)}{field.chip}</View> : null}
    <MapControls map={map} camera={camera} bottomInset={props.controlsInset} onLocated={setMe} locateTop={props.marking} follow={props.follow ? { mode: field.mode, denied: field.denied, onTap: field.tap } : undefined} />
    </View>
  );
}

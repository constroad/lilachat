import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { sidePanelFits, isLayerOn, layerPillDotsOf, observationsOfShown, pinsNearStreets, shownStreetsOf, addPhotoToProgress, reloadAfterPhotoAdd, definedStreetIdsOf, isShortSheet, expandLayerSheet, initialMapSheet, layerMapLinesOf, sheetForLayerPick, toggleLayersSheet, type LayerStreetSummary, type MapSheet, activeLayerOf, limaDayKey, workMapWorkFilter, viewWithLayers, visibleMarks, visibleObservations, type WorkMapMark, type WorkMapObservation, mapCardOf, mapPickAnchor, mapPickOnMap, type MapPick, type WorkMapPoint, visibleStationMarks, progressTargetOf, type Brush, type ManualPhotoUpload, type MapEditSend, type TraceUpload, type ServiceMapInReport, unitPinsOfDay, withMediaBounds, withPendingOf, approvingMapSend, approvingProgressSend, showsUnitPins, offlineAreaOf, type MapMoreKey, stretchLinesOf, suggestDischarges, workMapStageGroups, workMapView, type DischargePin, type StationMark, type StretchRange, type UnitDischarge, type MapPhoto, type ManualProgressDraft, type WorkMapLine, type WorkMap, type WorkMapFilter, type WorkMapView, type MarkFix } from '@lilachat/shared';
import { Modal } from '../../../ui/Modal';
import { useColores } from '../../../ui/tema';
import { useMargenes } from '../../../ui/useMargenes';
import { WorkMapDischarges, type ProgressSend } from './WorkMapDischarges';
import { WorkMapExport } from './WorkMapExport';
import { ShareProgress } from './ShareProgress';
import { WorkMapFilters, WorkMapLegend } from './WorkMapFilters';
import { BoardSheet } from './BoardSheet';
import { LayersButton, MAP_SHADOW } from './MapFloating';
import { MapMoreMenu } from './MapMoreMenu';
import { WorkMapPanel } from './WorkMapPanel';
import type { StreetDeleteSend } from './StreetDelete';
import { ManualProgress, type PhotoAsset } from './ManualProgress';
import { ProgressFeed } from './ProgressFeed';
import { takeFieldPhoto, type TraceFile } from '../useDriveUpload';
import { StreetScopes } from './StreetScopes';
import { DeletedWork } from './DeletedWork';
import { WorkMapSurface } from './WorkMapSurface';
import { BrushMap, WorkLayersSheet, type LayersKind } from './WorkLayers';
import { usePhotoLayer } from './MapPhotos';
import { MapLayersPanel, useMapLayers } from './MapLayersPanel';
import { MapDayChips, useMapDays } from './MapDays';
import { PrimeCoatSuggestions } from './PrimeCoat';
import { useByApprove } from './PendingProgress';
import { MapCardView } from './MapCardView';
import { WorkMapItems, type LiftRow } from './WorkMapItems';
import { useFileViewer } from '../useFileViewer';
import { ServiceCroquisScreen } from './ServiceCroquis';
import { AvanceMode } from './AvanceMode';
import { NewLayerSheet } from './NewLayer';
import { LayerChips } from './LayerChips';
import { hasStageChips, MapStageEmptyNote, MapStagePickers, MapTramoSelect } from './MapStagePickers';
import { LayerSheet } from './LayerSheet';
import { CardActions, WorkCarousel, useWorkCards } from './WorkCarousel';
import { MapTramosContext, useMapTramos } from './TramoLayers';
import { useDisposicion } from '../../../ui/useDisposicion';
import { OfflineMapSheet } from './OfflineMapSheet';
import { useOfflinePack } from './useOfflineMap';
import { MarkHereButton, MarkHereSheet, WalkBar, type WalkProps } from './WalkMap';
import { useQueuedMarks } from './markJobs';
import { MapEditScreen } from './MapEditScreen';
import { MapContexts, useMapContexts } from './mapContexts';

type PhotoLayer = ReturnType<typeof usePhotoLayer>;
const NO_MARKS: NonNullable<WorkMap['marks']> = [];
const NO_OBSERVATIONS: NonNullable<WorkMap['observations']> = [];
/** The card stays readable on a tablet or a phone turned sideways. */
const CARD_MAX_WIDTH = 440;

/**
 * The card picked on the full map or in the lists (José 19/11): a list item opens the full map
 * there; an observation with no place shows its card under the lists instead.
 */
function useMapPick(map: WorkMap, openFull: () => void, onLift?: (row: LiftRow) => void) {
  const [selected, setSelected] = useState<MapPick | null>(null);
  const [startAt, setStartAt] = useState<WorkMapPoint | null>(null);
  const files = useFileViewer();
  const [marks, observations] = [map.marks ?? NO_MARKS, map.observations ?? NO_OBSERVATIONS];
  const card = selected ? mapCardOf(selected, marks, observations) : null;
  const placed = selected ? Boolean(mapPickAnchor(selected, marks, observations)) : false;
  const pickFromList = (pick: MapPick) => {
    setSelected(pick);
    const anchor = mapPickAnchor(pick, marks, observations);
    if (!anchor) return;
    setStartAt(anchor);
    openFull();
  };
  const close = () => setSelected(null);
  // A pin right under a drawing opens the drawing's card, which carries the pin's photos (José 19/11).
  const pickOnMap = (pick: MapPick) => setSelected(mapPickOnMap(pick, marks, observations));
  const inline = card && !placed ? <View className="mt-4"><MapCardView card={card} onClose={close} onPhoto={(photo, all) => files.open(photo, all)} /></View> : null;
  const items = marks.length || observations.length ? <View>{inline}<WorkMapItems map={map} onPick={pickFromList} onLift={onLift} /></View> : null;
  return { selected, setSelected, pickOnMap, card: placed ? card : null, close, startAt, clearStart: () => setStartAt(null), items, files };
}

type MapPicks = ReturnType<typeof useMapPick>;

const SAID_MS = 4000;

/** A line over the walk that goes by itself («Giba guardada en el teléfono…»). */
function useSaid() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return undefined;
    const timer = setTimeout(() => setText(null), SAID_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return { text, say: setText };
}

function FullMap(props: { streets: WorkMap['streets']; view: WorkMapView; labels: StationMark[]; open: boolean; onClose: () => void; pins: DischargePin[]; stretches: WorkMapLine[]; stations: StationMark[]; bare: WorkMapLine[]; photos: PhotoLayer; marks: readonly WorkMapMark[]; observations: readonly WorkMapObservation[]; picks: MapPicks; /** «Recorrido» (José 30/12): following her, the bar and «Marcar aquí». */ walk?: WalkProps }) {
  const colors = useColores();
  const margins = useMargenes();
  const { picks, walk } = props;
  // The sheet takes her live reading while it is open: the first one may be the phone's last known, ±100 m.
  const [marking, setMarking] = useState(false);
  const [liveFix, setLiveFix] = useState<MarkFix | null>(null);
  const said = useSaid();
  // The overlay is drawn above this screen: the map's contexts go in again (APK E2E 30/12).
  const kept = useMapContexts();
  return (
    <Modal visible={props.open} animationType="slide" onRequestClose={props.onClose}>
      <MapContexts kept={kept}>
      <View className="flex-1 bg-background">
        {props.open ? <WorkMapSurface follow={props.streets} followFirst={Boolean(walk)} foot={walk?.marks ? (fix) => <MarkHereButton fix={fix} onPress={(at) => { setLiveFix(at); setMarking(true); }} onFix={marking ? setLiveFix : undefined} /> : undefined} view={props.view} labels={props.labels} moves controlsInset={margins.pie} stations={props.stations} bare={props.bare} marks={props.marks} observations={props.observations} onPick={picks.pickOnMap} startAt={picks.startAt} pins={props.photos.shown ? props.photos.pins : props.pins} onPin={props.photos.shown ? props.photos.openPin : undefined} stretches={props.stretches} /> : null}
        {picks.card ? (
          <View className="absolute inset-x-3 items-center" style={{ bottom: margins.pie + 72 }}>
            <View style={{ width: '100%', maxWidth: CARD_MAX_WIDTH }}>
              <MapCardView card={picks.card} onClose={picks.close} onPhoto={(photo, all) => picks.files.open(photo, all)} />
            </View>
          </View>
        ) : null}
        {walk ? <WalkBar top={margins.cabecera} offline={walk.offline} waiting={walk.waiting} onBack={props.onClose} /> : (
          <Pressable testID="mapa-cerrar-completo" accessibilityLabel="Cerrar el mapa" onPress={props.onClose} className="absolute right-3 h-12 w-12 items-center justify-center rounded-full bg-surface" style={{ top: margins.cabecera + 8 }}>
            <X size={22} color={colors['on-surface']} />
          </Pressable>
        )}
        {said.text ? <View pointerEvents="none" className="absolute inset-x-3 items-center" style={{ top: margins.cabecera + 72 }}><Text testID="recorrido-aviso" className="rounded-xl bg-on-surface px-4 py-2.5 text-[14px] font-semibold text-surface">{said.text}</Text></View> : null}
      </View>
      {walk?.marks ? <MarkHereSheet open={marking} fix={liveFix} onClose={() => setMarking(false)} onMarked={said.say} /> : null}
      {props.photos.viewer}
      {picks.files.viewer}
      </MapContexts>
    </Modal>
  );
}

const NO_DISCHARGES: UnitDischarge[] = [];
const NO_MAP_PHOTOS: MapPhoto[] = [];
const NO_UNIT_PINS: DischargePin[] = [];
const NO_LINES: WorkMapLine[] = [];
const NO_ROWS: LayerStreetSummary[] = [];
/** The strip beside «Más»: its own width, clipped, never under the button. */
const STRIP_BESIDE_MORE = { flex: 1, minWidth: 0, overflow: 'hidden' } as const;
/** A little air between the last chip and «Más» once scrolled to the end. */
const STRIP_END_ROOM = 4;

/** The units of the Control de pista over the map: the suggestion, its pins and the stretches being confirmed. */
function useDischarges(map: WorkMap, discharges: UnitDischarge[], day: string, days: string[]) {
  const suggestion = useMemo(() => suggestDischarges(map, discharges), [map, discharges]);
  const [ranges, setRanges] = useState<Record<string, StretchRange>>({});
  // The chosen day's units, numbered inside their day and ringed with its color (José 09/11).
  const pins = useMemo(() => unitPinsOfDay(suggestion, discharges, day, days), [suggestion, discharges, day, days]);
  const stretches = useMemo(() => stretchLinesOf(map, suggestion.stretches, ranges), [map, suggestion, ranges]);
  return { suggestion, ranges, pins, stretches, onRange: (streetId: string, range: StretchRange) => setRanges((before) => ({ ...before, [streetId]: range })) };
}

type BoardProps = { /** «Levantar» on an open observation (José 27/11). */ onLift?: (row: LiftRow) => void; map: WorkMap; pageUrl: string; title: string; serviceId: string; /** The service's state beside «Avance de la obra». */ badge?: ReactNode; discharges?: UnitDischarge[]; /** Field photos with their place: the «Fotos» layer (José 08/11). */ mapPhotos?: MapPhoto[]; send?: ProgressSend; /** «Una sola calle» (o-02); «+ Nuevo tramo» passes the stage picked over the map. */ onDraw?: (stageId?: string) => void; /** «Editar» the tramo picked in the select (José 30/12). */ onEditStreet?: (streetId: string) => void; /** «Marcar calles» (ma02). */ onArea?: () => void; /** «Borrar calle»: anyone, logical (José 07/11). */ deleteStreet?: StreetDeleteSend; /** Stretches, stages and works (o-03 to o-05). */ editMap?: MapEditSend; /** A space admin: «Borrados» and «Restaurar» (José 07/11). */ admin?: boolean; /** Photos of «Registrar avance» (o-06). */ uploadPhoto?: ManualPhotoUpload<PhotoAsset>; /** KMZ or KML for «Importar» (o-12). */ uploadTrace?: TraceUpload<TraceFile>; /** «Incluir en el informe» as Portal has it. */ mapInReport?: ServiceMapInReport; /** What the last save answered, over the map. */ notice?: string | null; /** Reads the map again (after «Editar croquis»). */ reload?: () => void };

type FloatingProps = { /** The strip of layers (ma01). */ layerChips: ReactNode; /** The stage chips, when the work has them (a row of their own). */ stagePickers: ReactNode | null; /** The tramo select, first in the second row. */ tramoSelect: ReactNode; /** «X aún sin tramos en el mapa». */ stageNote: ReactNode; notice?: string | null; layersOpen: boolean; onLayers: () => void; /** The works switched on, as dots on «Capas». */ dots: readonly string[]; onMore: (key: MapMoreKey) => void; draws: boolean; edits: boolean; admin: boolean; /** «Registrar avance» in «Más» only when no layer sheet carries it. */ record: boolean };

/**
 * The top of the map (José 30/12, as Portal's client link): ONE toolbar with the stage chips and the tramo
 * select, the «Capas» pill and «Más»; under it the strip of layers (ma01) when the stages took the toolbar.
 * Without stages the strip of layers goes in the toolbar. The cut, the work and the legend live in «Capas».
 */
function MapTop(props: FloatingProps) {
  // With stages, their chips take the whole first row (E2E 30/12: beside «Capas» and «Más» they got ~200 dp on a
  // tablet and the tramo select slid out of sight); the select opens the second row, before the strip of layers.
  const strip = <View pointerEvents="box-none" className="min-w-0 flex-1 flex-row items-center">{props.tramoSelect}<View pointerEvents="box-none" style={STRIP_BESIDE_MORE}>{props.layerChips}</View></View>;
  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 top-3 gap-2">
      {props.stagePickers ? <View pointerEvents="box-none">{props.stagePickers}</View> : null}
      {/* The strip takes only the width left of «Capas» and «Más» and clips there (E2E 28/11). */}
      <View pointerEvents="box-none" className="flex-row items-center gap-2 pr-3">
        <View pointerEvents="box-none" style={STRIP_BESIDE_MORE}>{strip}</View>
        <LayersButton open={props.layersOpen} onToggle={props.onLayers} dots={props.dots} />
        <MapMoreMenu onPick={props.onMore} draws={props.draws} edits={props.edits} admin={props.admin} share screen="open" fieldTools record={props.record} offline />
      </View>
      {props.stageNote}
      {props.notice ? <Text testID="mapa-aviso" accessibilityRole="alert" className="mx-3 self-start rounded-xl border border-primary/30 bg-surface px-3 py-2 text-[14px] font-semibold text-on-surface" style={MAP_SHADOW}>{props.notice}</Text> : null}
    </View>
  );
}

/**
 * The map of the work on the phone (José 20/11, design mapa-v2): the map takes the screen under the
 * service's head and moves; the days, the cut and the tools float over it. «Capas» opens the panel
 * (layers, progress, what waits, the lists) as a sheet; «Más» holds «Compartir avance» and the full
 * screen.
 */
export function WorkMapBoard(props: BoardProps) {
  const { pageUrl } = props;
  // José 28/11: no approval. An admin's record approves itself; a member's counts on the map anyway.
  const editMap = useMemo(() => (props.admin && props.editMap ? approvingMapSend(props.editMap) : props.editMap), [props.admin, props.editMap]);
  const progressSend = useMemo(() => (props.admin && props.editMap && props.send ? approvingProgressSend(props.send, props.editMap) : props.send), [props.admin, props.editMap, props.send]);
  // What Portal still keeps pending comes with the map and counts as done. Without the list, today's map.
  const byApprove = useByApprove(editMap, props.map);
  const map = useMemo(() => withPendingOf(props.map, byApprove.list), [props.map, byApprove.list]);
  const [filter, setFilter] = useState<WorkMapFilter>({});
  const [wide, setWide] = useState(false);
  // «Recorrer obra» (José 30/12): the full map that follows her and drops marks where she stands.
  const [walking, setWalking] = useState(false);
  const [side, setSide] = useState<'export' | 'share' | 'offline' | null>(null);
  const [streetId, setStreetId] = useState<string | null>(null);
  const [seeingDeleted, setSeeingDeleted] = useState(false);
  const [recordingStart, setRecordingStart] = useState(false);
  const [recordDraft, setRecordDraft] = useState<ManualProgressDraft | undefined>(undefined);
  // «Registrar avance» (ma04): the street it opens on, or null for the GPS to pick it.
  const [recording, setRecording] = useState<{ streetId: string | null; workId: string | null } | null>(null);
  const [layers, setLayers] = useState<LayersKind | null>(null);
  // «Nueva capa» (ma03) brushes from the map or from «Modo Avance»: the brush returns there.
  const [brush, setBrush] = useState<{ brush: Brush; from: LayersKind | 'map' | 'avance' } | null>(null);
  const [newLayer, setNewLayer] = useState(false);
  // Design ma01 (José 28/11): the layer's peek opens with the map; «Capas y leyenda» only from its button.
  const [sheet, setSheet] = useState<MapSheet>(() => initialMapSheet(props.map.works.length));
  const [croquisOpen, setCroquisOpen] = useState(false);
  // The zoom and «Mi ubicación» rise over the sheet instead of hiding under it (José 28/11).
  const [sheetHeight, setSheetHeight] = useState(0);
  const [chosenLayer, setChosenLayer] = useState<string | null>(null);
  // The work picked in the map's select is the active layer too, so the sheet and the map agree.
  const layer = useMemo(() => activeLayerOf(map, byApprove.list, filter.workId ?? chosenLayer, limaDayKey(new Date()), filter), [map, byApprove.list, filter, chosenLayer]);
  // A new stage or tramo: the picked tramo of the sheet goes (it may not be in sight any more).
  const pickFilter = (next: WorkMapFilter) => { tramos.clear(); setFilter(next); };
  // «+ Nuevo tramo» opens the editor with the stage picked over the map (prototype: «+ Nuevo tramo en Etapa 1»).
  const addTramo = props.onDraw ? () => props.onDraw?.(filter.stageId) : undefined;
  const pickLayer = (id: string) => { tramos.clear(); setChosenLayer(id); setSheet(sheetForLayerPick); if (filter.workId) setFilter(workMapWorkFilter(filter, id)); };
  const { amplia } = useDisposicion();
  // Beside the map only when the board itself has room (E2E 30/12: tablet portrait beside the chats hid the map).
  const [boardWidth, setBoardWidth] = useState(0);
  const besideMap = amplia && sidePanelFits(boardWidth);
  const [avance, setAvance] = useState<{ workId: string | null } | null>(null);
  // «Editar mapa» (José 30/12): every drawing tool in one bar over the map.
  const [editing, setEditing] = useState(false);
  const target = useMemo(() => progressTargetOf(map), [map]);
  // José 30/12: the base map of the work's zone kept on the phone; the download goes on with the sheet closed.
  const offlineArea = useMemo(() => offlineAreaOf(map), [map]);
  const offline = useOfflinePack(props.serviceId, offlineArea);
  const openStreet = (id: string | null, record = false, draft?: ManualProgressDraft) => { setRecordingStart(record); setRecordDraft(draft); setStreetId(id); };
  // No street to frame: the map frames the photos and the units (Portal via José 09/11).
  const view = useMemo(() => withMediaBounds(workMapView(map, filter), props.mapPhotos ?? NO_MAP_PHOTOS, props.discharges ?? NO_DISCHARGES), [map, filter, props.mapPhotos, props.discharges]);
  const groups = useMemo(() => workMapStageGroups(map, view), [map, view]);
  const stations = useMemo(() => visibleStationMarks(map.streets, view.streets.map((street) => street.id)), [map, view]);
  const mapDays = useMapDays(props.mapPhotos ?? NO_MAP_PHOTOS, props.discharges ?? NO_DISCHARGES);
  const pista = useDischarges(map, props.discharges ?? NO_DISCHARGES, mapDays.day, mapDays.days);
  // The units' numbers, plates and stretches only under the paving work (José 09/11).
  const mapLayers = useMapLayers();
  // José 30/12 (as Portal): a stage, then a tramo, cut the observations, the photos and the units to their streets.
  const shown = useMemo(() => shownStreetsOf(map, filter), [map, filter]);
  const units = showsUnitPins(map, filter) && isLayerOn(mapLayers.layers, 'field', 'units');
  const unitPins = useMemo(() => (units ? [...pinsNearStreets(pista.pins, shown)] : NO_UNIT_PINS), [units, pista.pins, shown]);
  const photos = usePhotoLayer(map, mapDays.photos, mapDays.days);
  const photoPins = useMemo(() => [...pinsNearStreets(photos.pins, shown)], [photos.pins, shown]);
  const stretches = units ? pista.stretches : NO_LINES;
  const picks = useMapPick(map, () => setWide(true), props.onLift);
  const drawn = useMemo(() => ({ view: viewWithLayers(view, mapLayers.layers), marks: visibleMarks(map.marks ?? NO_MARKS, mapLayers.layers), observations: visibleObservations(observationsOfShown(map.observations ?? NO_OBSERVATIONS, shown), mapLayers.layers) }), [view, map, mapLayers.layers, shown]);
  // What she marked on the walk shows at once, before Portal has it.
  const queued = useQueuedMarks(props.serviceId, drawn.marks, props.reload);
  const lines = useMemo(() => layerMapLinesOf({ map, view: drawn.view, filter, workId: layer.workId, rows: layer.summary?.streets ?? NO_ROWS, hidden: Boolean(layer.workId && mapLayers.layers.works.includes(layer.workId)) }), [map, drawn.view, filter, layer, mapLayers.layers]);
  // «Programado» off leaves only what is done (Portal's field layer).
  const planned = isLayerOn(mapLayers.layers, 'field', 'planned');
  const layered = useMemo(() => ({ ...drawn.view, planned: planned ? lines.planned : NO_LINES, done: lines.done }), [drawn.view, lines, planned]);
  // José 26/12 (pm-04/pm-05): where each tramo starts and ends; the one picked in the sheet, zoomed in.
  const shownIds = useMemo(() => view.streets.map((street) => street.id), [view]);
  const tramos = useMapTramos(map.streets, shownIds, layer.summary?.streets);
  const surfaceTramos = useMemo(() => ({ ...tramos.map, sheetPx: besideMap ? 0 : sheetHeight }), [tramos.map, besideMap, sheetHeight]);
  // «Hasta hoy», the work and the days moved here from the top of the map (José 28/11), with the legend.
  const controls = <View className="gap-3 pt-1"><WorkMapFilters map={map} view={view} filter={filter} onFilter={setFilter} /><MapDayChips options={mapDays.options} day={mapDays.day} onDay={mapDays.setDay} /><WorkMapLegend view={view} defined={definedStreetIdsOf(map).size} /></View>;
  const layersNode = <MapLayersPanel map={map} view={view} filter={filter} units={showsUnitPins(map, filter) ? pista.pins.length : 0} layers={mapLayers.layers} onToggle={mapLayers.toggle} controls={controls} photos={photos.available ? { count: photos.count, shown: photos.shown, onToggle: () => photos.setShown(!photos.shown), reports: photos.reports, onToggleReport: photos.toggleReport } : undefined} />;
  const closeFull = () => { setWide(false); setWalking(false); picks.clearStart(); picks.close(); };
  const discharges = pista.suggestion.units.length ? <WorkMapDischarges map={map} serviceId={props.serviceId} suggestion={pista.suggestion} send={progressSend} ranges={pista.ranges} onRange={pista.onRange} /> : null;
  const primeCoat = editMap && props.mapPhotos?.length ? <PrimeCoatSuggestions map={map} photos={props.mapPhotos} onRecord={(id, draft) => openStreet(id, true, draft)} /> : null;
  // José 28/11 (design ma05): «Avances» with Hoy / Semana / Todo; an admin undoes any record there.
  const { uploadPhoto } = props;
  // After a photo, the history loads again (no polling): Portal sends the thumbnail with it.
  const addPhoto = editMap && uploadPhoto ? reloadAfterPhotoAdd((id: string) => addPhotoToProgress({ take: takeFieldPhoto, upload: uploadPhoto, send: editMap, progressId: id }), byApprove.reload) : undefined;
  const feed = editMap && (byApprove.list || byApprove.failed) ? <ProgressFeed map={map} list={byApprove.list} failed={byApprove.failed} onRetry={byApprove.reload} admin={Boolean(props.admin)} onAddPhoto={addPhoto} onOpenPhotos={(first, all) => picks.files.open(first, all)} onUndo={(id) => byApprove.undo(id).then((failure) => { if (!failure) props.reload?.(); return failure; })} /> : null;
  const top = discharges || primeCoat || feed ? <View className="gap-5">{feed}{discharges}{primeCoat}</View> : null;
  const more = (key: MapMoreKey) => {
    if (key === 'share' || key === 'export' || key === 'offline') setSide(key);
    else if (key === 'screen') setWide(true);
    else if (key === 'draw') props.onDraw?.();
    else if (key === 'area') props.onArea?.();
    else if (key === 'stages' || key === 'works') setLayers(key);
    else if (key === 'open' && pageUrl) void Linking.openURL(pageUrl);
    else if (key === 'record') record?.();
    else if (key === 'avance') setAvance({ workId: layer.workId });
    else if (key === 'croquis') setCroquisOpen(true);
    else if (key === 'edit') setEditing(true);
    else setSeeingDeleted(true);
  };
  const record = editMap && target.kind !== 'none' ? () => setRecording({ streetId: target.kind === 'street' ? target.streetId : null, workId: layer.workId }) : undefined;
  const { summary } = layer;
  // «+ Etapa» (José 30/12): the stages' sheet, to create, rename or delete one and paint its streets.
  const addStage = editMap ? () => setLayers('stages') : undefined;
  const cards = useWorkCards(map, byApprove.list, layer.workId, filter);
  // José 30/12: the works slide in the card under the map, with «Recorrer obra» and «Registrar avance».
  const cardActions = <CardActions onField={() => setWalking(true)} onRecord={record} />;
  const carousel = cards.length ? <WorkCarousel cards={cards} onPick={pickLayer} wide={besideMap} /> : undefined;
  const sheetTramos = { rows: tramos.rows, picked: tramos.picked, onPick: tramos.pick, onBack: tramos.clear, onRecord: record ? (row: { streetId: string }) => setRecording({ streetId: row.streetId, workId: layer.workId }) : undefined };
  const layerSheet = summary ? (expanded: boolean) => <LayerSheet summary={summary} latest={layer.latest} badge={props.badge} onRecord={record} expanded={expanded} onExpand={besideMap ? undefined : () => setSheet(expandLayerSheet)} tramos={sheetTramos} carousel={carousel} actions={cardActions} /> : null;
  // After «Nueva capa» the map shows the new layer alone (ma03); off, the brush paints it first.
  const layerCreated = (id: string, paint: boolean) => {
    setNewLayer(false);
    if (paint) setBrush({ brush: { kind: 'work', id }, from: 'map' });
    else setFilter({ workId: id });
  };
  const brushDone = () => {
    const from = brush?.from;
    setBrush(null);
    if (from === 'avance') setAvance({ workId: brush?.brush.id ?? null });
    else if (from === 'map') setFilter({ workId: brush?.brush.id });
    else if (from) setLayers(from);
  };
  const action = summary ? cardActions : null;
  const panel = <BoardSheet sheet={sheet} side={besideMap} onSheet={setSheet} onHeight={setSheetHeight} compact={tramos.picked !== null} action={action} layerSheet={layerSheet} layers={layersNode} panel={(head) => <WorkMapPanel head={head} view={view} groups={groups} filter={filter} badge={props.badge} top={top} items={picks.items} deleteStreet={props.deleteStreet} onOpenStreet={(id) => openStreet(id)} />} />;
  return (
    <MapTramosContext.Provider value={surfaceTramos}>
    <View testID="mapa-servicio" className="flex-1" onLayout={(event) => setBoardWidth(event.nativeEvent.layout.width)}>
      {wide ? null : picks.files.viewer}
      <View className="flex-1 flex-row">
      <View className="flex-1 overflow-hidden bg-surface-variant">
        {wide ? null : <WorkMapSurface follow={map.streets} view={layered} controlsInset={besideMap || !isShortSheet(sheet) ? 0 : sheetHeight} moves stations={stations} bare={lines.base} labels={lines.labels} marks={queued.marks} observations={drawn.observations} onPick={picks.pickOnMap} pins={photos.shown ? photoPins : unitPins} onPin={photos.shown ? photos.openPin : undefined} stretches={stretches} />}
        {picks.card && !wide ? (
          <View className="absolute inset-x-3 bottom-20 items-center">
            <View style={{ width: '100%', maxWidth: CARD_MAX_WIDTH }}><MapCardView card={picks.card} onClose={picks.close} onPhoto={(photo, all) => picks.files.open(photo, all)} /></View>
          </View>
        ) : null}
        <MapTop layerChips={carousel ? null : <LayerChips testPrefix="mapa-capa" chips={layer.chips} onPick={pickLayer} endInset={STRIP_END_ROOM} />} stagePickers={hasStageChips(map, filter) || addStage ? <MapStagePickers map={map} filter={filter} onFilter={pickFilter} onAddStage={addStage} /> : null} tramoSelect={<MapTramoSelect map={map} filter={filter} onFilter={pickFilter} onEdit={props.onEditStreet} onAdd={addTramo} />} stageNote={<MapStageEmptyNote map={map} filter={filter} />} dots={layerPillDotsOf(map.works, mapLayers.layers)} notice={props.notice} layersOpen={sheet === 'layers'} onLayers={() => setSheet((now) => toggleLayersSheet(now, Boolean(action)))} onMore={more} draws={Boolean(props.onDraw)} edits={Boolean(editMap)} admin={Boolean(props.admin)} record={Boolean(record) && !summary} />
        {besideMap ? null : panel}
      </View>
      {besideMap ? panel : null}
      </View>
      <FullMap streets={map.streets} view={layered} labels={lines.labels} open={wide || walking} onClose={closeFull} pins={unitPins} stretches={stretches} stations={stations} bare={lines.base} photos={{ ...photos, pins: photoPins }} marks={queued.marks} observations={drawn.observations} picks={picks} walk={walking ? { offline: offline.state, waiting: queued.waiting, marks: Boolean(editMap) } : undefined} />
      {editMap ? <DeletedWork open={seeingDeleted} map={map} send={editMap} onClose={() => setSeeingDeleted(false)} /> : null}
      <StreetScopes map={map} streetId={streetId} send={editMap} uploadPhoto={props.uploadPhoto} startRecording={recordingStart} recordDraft={recordDraft} onClose={() => openStreet(null)} />
      {editMap && recording ? <ManualProgress map={map} streetId={recording.streetId} send={editMap} uploadPhoto={props.uploadPhoto} workId={recording.workId} onUndo={(id) => byApprove.undo(id).then((failure) => { if (!failure) props.reload?.(); return failure; })} onDone={() => { setRecording(null); byApprove.reload(); }} /> : null}
      <WorkMapExport open={side === 'export'} map={map} filter={filter} onFilter={setFilter} title={props.title} pageUrl={pageUrl} send={editMap} uploadTrace={props.uploadTrace} onClose={() => setSide(null)} />
      {editMap ? <WorkLayersSheet kind={layers} map={map} send={editMap} onBrush={(picked) => { setBrush({ brush: picked, from: layers ?? 'stages' }); setLayers(null); }} onNewLayer={() => { setLayers(null); setNewLayer(true); }} onClose={() => setLayers(null)} /> : null}
      {editMap ? <NewLayerSheet open={newLayer} map={map} send={editMap} onCreated={layerCreated} onClose={() => setNewLayer(false)} /> : null}
      {editMap && brush ? <BrushMap map={map} send={editMap} brush={brush.brush} onDone={brushDone} /> : null}
      {editMap && avance ? <AvanceMode map={map} filter={filter} title={props.title} send={editMap} byApprove={byApprove.list} onUndo={byApprove.undo} initialWorkId={avance.workId} onPaint={(id) => { setAvance(null); setBrush({ brush: { kind: 'work', id }, from: 'avance' }); }} onExit={() => setAvance(null)} /> : null}
      {editMap && editing ? <MapEditScreen map={map} marks={queued.marks} send={editMap} deleteStreet={props.deleteStreet} stageId={filter.stageId} onDraw={props.onDraw} reload={props.reload} onDone={() => setEditing(false)} /> : null}
      {editMap && croquisOpen ? <ServiceCroquisScreen send={editMap} title={props.title} onClose={() => { setCroquisOpen(false); props.reload?.(); }} /> : null}
      <OfflineMapSheet open={side === 'offline'} onClose={() => setSide(null)} area={offlineArea} state={offline.state} onDownload={() => void offline.download()} onRemove={() => void offline.remove()} />
      <ShareProgress open={side === 'share'} map={map} filter={filter} onFilter={setFilter} send={editMap} mapInReport={props.mapInReport} onClose={() => setSide(null)} />
    </View>
    </MapTramosContext.Provider>
  );
}

import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { lazyChunk } from '../../../ui/lazyChunk';
import { Paintbrush, Undo2 } from 'lucide-react';
import { offlineAreaOf, isLayerOn, layerPillDotsOf, observationsOfShown, pinsNearStreets, shownStreetsOf, addPhotoToProgress, reloadAfterPhotoAdd, definedStreetIdsOf, isShortSheet, collapseSheet, expandLayerSheet, initialMapSheet, layerMapLinesOf, sheetForLayerPick, toggleLayersSheet, type LayerStreetSummary, type MapSheet, activeLayerOf, limaDayKey, workMapWorkFilter, viewWithLayers, visibleMarks, visibleObservations, mapCardOf, mapPickAnchor, type MapPick, type WorkMapPoint, visibleStationMarks, brushTitle, progressTargetOf, type ManualPhotoUpload, type MapEditSend, type TraceUpload, type ServiceMapInReport, unitPinsOfDay, withMediaBounds, undoableOf, withPendingOf, approvingMapSend, approvingProgressSend, showsUnitPins, type DischargePin, type MapMoreKey, stretchLinesOf, suggestDischarges, workMapStageGroups, workMapView, type UnitDischarge, type WorkMap, type WorkMapFilter, type StretchRange, type MapPhoto, type ManualProgressDraft } from '@lilachat/shared';
import { WorkMapDischarges, type ProgressSend } from './WorkMapDischarges';
import { WorkMapExport } from './WorkMapExport';
import { ShareProgress } from './ShareProgress';
import { MapFilters } from './WorkMapOverlays';
import { MapLayersPanel, useMapLayers } from './MapLayersPanel';
import { LayersButton, MAP_ROUND, MAP_SEGMENT, MapLegendCard, MapToolGroup, SheetTop } from './MapFloating';
import { WorkMapPanel } from './WorkMapPanel';
import type { StreetDeleteSend } from './StreetDelete';
import { StreetScopes } from './StreetScopes';
import { DeletedWork } from './DeletedWork';
import { useBrush, WorkLayers, type LayersKind } from './WorkLayers';
import { MapEditFoot, MapEditTop, useMapEdit } from './MapEditBar';
import { usePhotoLayer } from './MapPhotos';
import { MapDayChips, useMapDays } from './MapDays';
import { PrimeCoatSuggestions } from './PrimeCoat';
import { useByApprove } from './PendingProgress';
import { ProgressFeed } from './ProgressFeed';
import { ManualProgress } from './ManualProgress';
import { MapMoreMenu } from './MapMoreMenu';
import { OfflineMapPanel } from './OfflineMapPanel';
import { useOfflineMapWeb } from './offlineMapWeb';
import { usePortalFileViewer } from '../PortalFileViewer';
import { WorkMapItems, type LiftRow } from './WorkMapItems';
import { MapCardView } from './MapCardView';
import { AvanceTop, useAvanceMode } from './AvanceMode';
import { NewLayer } from './NewLayer';
import { AvancePanel } from './AvancePanel';
import { ServiceCroquisFrame } from './ServiceCroquis';
import { LayerChips } from './LayerChips';
import { hasStagePickers, MapStageEmptyNote, MapStagePickers, MapTramoSelect, splitsStagePickers } from './MapStagePickers';
import { LayerSheet } from './LayerSheet';
import { CardActions, WorkCarousel, useWorkCards } from './WorkCarousel';
import { WalkMapWeb } from './WalkMapWeb';
import { MapTramosContext, useBoardTramos } from './tramoLayers';
import { useBackCloses } from '../../../pwa/useBackCloses';

const WorkMapCanvas = lazyChunk(() => import('./WorkMapCanvas'));

/** Under this width the panel goes under the map, as the design's phone (o-01 mobile). */
const WIDE_MIN_PX = 880;
/** The bar over the map: crumbs and tabs on the left, the actions on the right (o-01). */
export const MAP_HEAD_BAR = 'flex shrink-0 items-start gap-3 border-b border-outline/15 bg-surface px-4 pt-3 md:px-6';

/** Wide or narrow by the board's own width: the chat list beside it decides more than the window. */
function useWide(holder: RefObject<HTMLElement | null>): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const element = holder.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setWide((entry?.contentRect.width ?? 0) >= WIDE_MIN_PX));
    observer.observe(element);
    return () => observer.disconnect();
  }, [holder]);
  return wide;
}

/** How tall an element stands, kept current as it resizes; 0 while hidden. */
function useHeight(element: RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const target = element.current;
    if (!target || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setHeight(entry?.contentRect.height ?? 0));
    observer.observe(target);
    return () => observer.disconnect();
  }, [element]);
  return height;
}

/** The browser's full screen when it allows it; the layer over the page stands either way. */
function useFullScreen() {
  const holder = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    const followBrowser = () => {
      if (!document.fullscreenElement) setExpanded(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('fullscreenchange', followBrowser);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('fullscreenchange', followBrowser);
    };
  }, [expanded]);
  const open = () => {
    setExpanded(true);
    holder.current?.requestFullscreen?.().catch((failure: Error) => console.warn('work map: full screen refused', failure.name));
  };
  const close = () => {
    setExpanded(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  };
  useBackCloses(expanded, close);
  return { holder, expanded, open, close };
}

const NO_DISCHARGES: UnitDischarge[] = [];
const NO_MAP_PHOTOS: MapPhoto[] = [];
const NO_UNIT_PINS: DischargePin[] = [];
const NO_ROWS: LayerStreetSummary[] = [];
/** Under the peek the hidden panel keeps no head of its own: the peek is the layer's head. */
const HEAD_UNDER_PEEK = <span hidden />;

/** The units of the Control de pista over the map: the suggestion, its pins and the stretches being confirmed. */
function useDischarges(map: WorkMap, discharges: UnitDischarge[], day: string, days: string[]) {
  const suggestion = useMemo(() => suggestDischarges(map, discharges), [map, discharges]);
  const [ranges, setRanges] = useState<Record<string, StretchRange>>({});
  // The chosen day's units, numbered inside their day and ringed with its color (José 09/11).
  const pins = useMemo(() => unitPinsOfDay(suggestion, discharges, day, days), [suggestion, discharges, day, days]);
  const stretches = useMemo(() => stretchLinesOf(map, suggestion.stretches, ranges), [map, suggestion, ranges]);
  const onRange = (streetId: string, range: StretchRange) => setRanges((before) => ({ ...before, [streetId]: range }));
  return { suggestion, ranges, onRange, pins, stretches };
}

type BoardProps = { /** «Levantar» on an open observation (José 27/11). */ onLift?: (row: LiftRow) => void; map: WorkMap; pageUrl: string; title: string; serviceId: string; /** Crumbs and title (o-01). */ head?: ReactNode; /** The service's state beside «Avance de la obra». */ badge?: ReactNode; discharges?: UnitDischarge[]; /** Field photos with their place: the «Fotos» layer (José 08/11). */ mapPhotos?: MapPhoto[]; send?: ProgressSend; /** «Una sola calle» (o-02); «+ Nuevo tramo» passes the stage picked over the map. */ onDraw?: (stageId?: string) => void; /** «Editar» the tramo picked in the select (José 30/12). */ onEditStreet?: (streetId: string) => void; /** The stage and tramo picked, kept by the panel across the street editor. */ filter?: WorkMapFilter; onFilter?: (filter: WorkMapFilter) => void; /** «Marcar calles» (ma02). */ onArea?: () => void; /** «Borrar calle»: anyone, logical (José 07/11). */ deleteStreet?: StreetDeleteSend; /** Stretches, stages and works (o-03 to o-05). */ editMap?: MapEditSend; /** A space admin: «Borrados» and «Restaurar» (José 07/11). */ admin?: boolean; /** Photos of «Registrar avance» (o-06). */ uploadPhoto?: ManualPhotoUpload<File>; /** KMZ or KML for «Importar» (o-12). */ uploadTrace?: TraceUpload<File>; /** «Incluir en el informe» as Portal has it. */ mapInReport?: ServiceMapInReport; /** What the last save answered, over the map. */ notice?: string | null; /** Reads the map again (after «Editar croquis»). */ reload?: () => void };

type ToolProps = { pageUrl: string; expanded: boolean; /** «Capas» opens or folds the layers card (José 28/11: closed until pressed). */ layersOpen: boolean; /** The works switched on, as dots on «Capas». */ dots: readonly string[]; onLayersPanel: () => void; onPick: (key: Exclude<MapMoreKey, 'open'>) => void; draws: boolean; edits: boolean; admin: boolean; /** «Registrar avance» in «Más» only when no layer sheet carries it. */ record: boolean };

/** «Más» with «Compartir avance», the full screen, «Modo avance» and «Editar croquis» inside (José 28/11). */
const More = (props: ToolProps & { round: boolean; className: string }) => (
  <MapMoreMenu pageUrl={props.pageUrl} onPick={props.onPick} draws={props.draws} edits={props.edits} admin={props.admin} share screen={props.expanded ? 'close' : 'open'} fieldTools record={props.record} round={props.round} className={props.className} offline />
);

/** A computer (design mapa-v2 desktop): one segmented group «Capas | Más» beside the chips. */
const WideTools = (props: ToolProps) => (
  <MapToolGroup>
    <LayersButton open={props.layersOpen} onToggle={props.onLayersPanel} round={false} dots={props.dots} />
    <More {...props} round={false} className={`${MAP_SEGMENT} rounded-r-xl`} />
  </MapToolGroup>
);

/**
 * The top of the map (José 30/12, as Portal's client link): ONE toolbar with the stage chips and the tramo
 * select, «Capas» and «Más»; under it the strip of layers (ma01) when the stages took the toolbar, the empty
 * stage's note and the notice. Without stages the strip of layers goes in the toolbar.
 */
function MapTop(props: { tools: ToolProps; wide: boolean; chips: ReactNode; stagePickers: ReactNode | null; /** A phone with stage chips: the tramo select opens the second row. */ tramoBelow: ReactNode | null; stageNote: ReactNode; notice: ReactNode }) {
  return (
    <div data-testid="mapa-flotante" className={`pointer-events-none absolute z-10 flex flex-col gap-2 ${props.wide ? 'inset-x-4 top-4' : 'inset-x-3 top-3'}`}>
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">{props.stagePickers ?? props.chips}</div>
        {props.wide ? <WideTools {...props.tools} /> : <><LayersButton open={props.tools.layersOpen} onToggle={props.tools.onLayersPanel} round dots={props.tools.dots} /><More {...props.tools} round className={MAP_ROUND} /></>}
      </div>
      {props.tramoBelow ? <div className="flex min-w-0 items-center gap-2">{props.tramoBelow}<div className="min-w-0 flex-1">{props.chips}</div></div> : props.stagePickers ? props.chips : null}
      {props.stageNote}
      {props.notice ? <div className="min-w-0">{props.notice}</div> : null}
    </div>
  );
}

/** The band over the map while the brush is on (o-04, o-05): what is painted, «Deshacer» and «Listo». */
function BrushBand(props: { title: string; label: string | null; error: string | null; canUndo: boolean; onUndo: () => void; onDone: () => void }) {
  return (
    <div data-testid="mapa-brocha" className="absolute inset-x-3 top-3 z-10 rounded-xl border border-primary/30 bg-surface/95 p-3 shadow-lg backdrop-blur">
      <div className="flex items-center gap-2">
        <Paintbrush size={16} className="shrink-0 text-primary" />
        <p className="min-w-0 flex-1 text-[13px] font-semibold text-on-surface">{props.title}{props.label ? <span data-testid="brocha-cuenta" className="block text-[12px] font-normal text-on-surface-variant">{props.label}</span> : null}</p>
        <button type="button" data-testid="brocha-deshacer" disabled={!props.canUndo} onClick={props.onUndo} className="flex h-9 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-primary disabled:opacity-40"><Undo2 size={14} />Deshacer</button>
        <button type="button" data-testid="brocha-listo" onClick={props.onDone} className="h-9 rounded-lg bg-primary px-3 text-[13px] font-semibold text-on-primary">Listo</button>
      </div>
      {props.error ? <p role="alert" data-testid="brocha-error" className="mt-1.5 text-[12px] font-semibold text-error">{props.error}</p> : null}
    </div>
  );
}

const NO_LINES: ReturnType<typeof stretchLinesOf> = [];
const NO_MARKS: NonNullable<WorkMap['marks']> = [];
const NO_OBSERVATIONS: NonNullable<WorkMap['observations']> = [];

/**
 * The card picked on the map or in the panel's lists (José 19/11): a pick from the list flies the
 * map there; an observation with no place shows its card in the panel instead.
 */
function useMapPick(map: WorkMap, onLift?: (row: LiftRow) => void) {
  const [selected, setSelected] = useState<MapPick | null>(null);
  const [focus, setFocus] = useState<WorkMapPoint | null>(null);
  const viewer = usePortalFileViewer();
  const [marks, observations] = [map.marks ?? NO_MARKS, map.observations ?? NO_OBSERVATIONS];
  const pickFromList = (pick: MapPick) => {
    setSelected(pick);
    const anchor = mapPickAnchor(pick, marks, observations);
    if (anchor) setFocus({ ...anchor });
  };
  const unplaced = selected && !mapPickAnchor(selected, marks, observations) ? mapCardOf(selected, marks, observations) : null;
  const inline = unplaced ? <div className="pt-4"><MapCardView card={unplaced} onClose={() => setSelected(null)} onPhoto={(photo, all) => viewer.open(photo, all)} /></div> : null;
  const items = marks.length || observations.length ? <>{inline}<WorkMapItems map={map} onPick={pickFromList} onLift={onLift} /></> : null;
  return { selected, setSelected, focus, items, openPhoto: viewer.open, viewer: viewer.viewer };
}

/**
 * The map of the work as the design draws it (`o-01-mapa-obra`): the bar with the service's tabs,
 * the literal map with its filters floating, and the panel of progress on the right; on a narrow
 * screen the panel goes under the map. «Compartir avance» opens the export in that panel (`o-12`).
 */
export function WorkMapBoard(props: BoardProps) {
  const { pageUrl } = props;
  // José 28/11: no approval. An admin's record approves itself; a member's counts on the map anyway.
  const editMap = useMemo(() => (props.admin && props.editMap ? approvingMapSend(props.editMap) : props.editMap), [props.admin, props.editMap]);
  const progressSend = useMemo(() => (props.admin && props.editMap && props.send ? approvingProgressSend(props.send, props.editMap) : props.send), [props.admin, props.editMap, props.send]);
  // What Portal still keeps pending comes with the map and counts as done. Without the list, today's map.
  const byApprove = useByApprove(editMap, props.map);
  const map = useMemo(() => withPendingOf(props.map, byApprove.list), [props.map, byApprove.list]);
  // The panel may keep the stage and tramo picked: on the web the street editor covers the board and remounts it.
  const [ownFilter, setOwnFilter] = useState<WorkMapFilter>({});
  const filter = props.filter ?? ownFilter;
  const setFilter = props.onFilter ?? setOwnFilter;
  const [side, setSide] = useState<'export' | 'share' | 'offline' | null>(null);
  // «Recorrer obra» (José 30/12): the whole window follows her and drops marks where she stands.
  const [walking, setWalking] = useState(false);
  const toggleSide = (next: 'export' | 'share' | 'offline') => setSide((shown) => (shown === next ? null : next));
  const [streetId, setStreetId] = useState<string | null>(null);
  const [seeingDeleted, setSeeingDeleted] = useState(false);
  const [layers, setLayers] = useState<LayersKind | null>(null);
  const brushing = useBrush(map, editMap);
  // «Editar mapa» (José 30/12): every drawing tool in one bar over the map.
  const edit = useMapEdit({ map, send: editMap, deleteStreet: props.deleteStreet, stageId: filter.stageId, onDraw: props.onDraw, reload: props.reload });
  const closeLayers = () => { setLayers(null); brushing.setBrush(null); };
  const avance = useAvanceMode(map, filter);
  // «Nueva capa» (ma03): opened from «Trabajos» or from «Modo Avance», where the new layer is picked.
  const [newLayer, setNewLayer] = useState<'map' | 'avance' | null>(null);
  const [recordingStart, setRecordingStart] = useState(false);
  const [recordDraft, setRecordDraft] = useState<ManualProgressDraft | undefined>(undefined);
  // «Registrar avance» (ma04): the street it opens on, or null for the GPS to pick it.
  const [recording, setRecording] = useState<{ streetId: string | null; workId: string | null } | null>(null);
  // Design ma01: the active layer (the first until one is picked) drives the sheet and «Registrar».
  const [chosenLayer, setChosenLayer] = useState<string | null>(null);
  // The work picked in the map's select is the active layer too, so the sheet and the map agree.
  const layer = useMemo(() => activeLayerOf(map, byApprove.list, filter.workId ?? chosenLayer, limaDayKey(new Date()), filter), [map, byApprove.list, filter, chosenLayer]);
  const target = useMemo(() => progressTargetOf(map), [map]);
  // José 30/12: the base map of the work's zone kept in the browser for the field.
  const offlineArea = useMemo(() => offlineAreaOf(map), [map]);
  const offline = useOfflineMapWeb(props.serviceId, offlineArea);
  const openStreet = (id: string | null, record = false, draft?: ManualProgressDraft) => { setRecordingStart(record); setRecordDraft(draft); setStreetId(id); };
  const record = () => setRecording({ streetId: target.kind === 'street' ? target.streetId : null, workId: layer.workId });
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
  const photoLayer = usePhotoLayer(map, mapDays.photos, mapDays.days);
  const photoPins = useMemo(() => [...pinsNearStreets(photoLayer.pins, shown)], [photoLayer.pins, shown]);
  const stretches = units ? pista.stretches : NO_LINES;
  const { holder, expanded, open, close } = useFullScreen();
  const picks = useMapPick(map, props.onLift);
  const wide = useWide(holder);
  const discharges = pista.suggestion.units.length ? <WorkMapDischarges map={map} serviceId={props.serviceId} suggestion={pista.suggestion} send={progressSend} ranges={pista.ranges} onRange={pista.onRange} /> : null;
  const primeCoat = editMap && props.mapPhotos?.length ? <PrimeCoatSuggestions map={map} photos={props.mapPhotos} onRecord={(id, draft) => openStreet(id, true, draft)} /> : null;
  // José 28/11 (design ma05): «Avances» with Hoy / Semana / Todo; an admin undoes any record there.
  const { uploadPhoto } = props;
  // After a photo, the history loads again (no polling): Portal sends the thumbnail with it.
  const addPhoto = editMap && uploadPhoto ? reloadAfterPhotoAdd((id: string, file: File) => addPhotoToProgress({ take: async () => ({ shot: file }), upload: uploadPhoto, send: editMap, progressId: id }), byApprove.reload) : undefined;
  const feed = editMap && (byApprove.list || byApprove.failed) ? <ProgressFeed map={map} list={byApprove.list} failed={byApprove.failed} onRetry={byApprove.reload} admin={Boolean(props.admin)} onAddPhoto={addPhoto} onOpenPhotos={picks.openPhoto} onUndo={(id) => byApprove.undo(id).then((failure) => { if (!failure) props.reload?.(); return failure; })} /> : null;
  const top = discharges || primeCoat || feed ? <div className="space-y-5">{feed}{discharges}{primeCoat}</div> : null;
  const streetPanel = streetId ? <StreetScopes key={`${streetId}|${recordingStart}|${recordDraft?.fromM}-${recordDraft?.toM}`} map={map} streetId={streetId} send={editMap} uploadPhoto={props.uploadPhoto} startRecording={recordingStart} recordDraft={recordDraft} onBack={() => openStreet(null)} /> : null;
  const deletedPanel = seeingDeleted && editMap ? <DeletedWork map={map} send={editMap} onClose={() => setSeeingDeleted(false)} /> : null;
  const sidePanel = side === 'export'
    ? <WorkMapExport map={map} filter={filter} onFilter={setFilter} title={props.title} pageUrl={pageUrl} send={editMap} uploadTrace={props.uploadTrace} onClose={() => setSide(null)} />
    : side === 'share' ? <ShareProgress map={map} filter={filter} onFilter={setFilter} send={editMap} mapInReport={props.mapInReport} onClose={() => setSide(null)} />
    : side === 'offline' ? <OfflineMapPanel area={offlineArea} state={offline.state} onDownload={() => void offline.download()} onRemove={() => void offline.remove()} onClose={() => setSide(null)} /> : null;
  const layersPanel = layers && editMap ? <WorkLayers map={map} kind={layers} send={editMap} brush={brushing.brush} onBrush={brushing.setBrush} onNewLayer={() => { closeLayers(); setNewLayer('map'); }} onClose={closeLayers} /> : null;
  const drawn = useMemo(() => ({ view: viewWithLayers(view, mapLayers.layers), marks: visibleMarks(map.marks ?? NO_MARKS, mapLayers.layers), observations: visibleObservations(observationsOfShown(map.observations ?? NO_OBSERVATIONS, shown), mapLayers.layers) }), [view, map, mapLayers.layers, shown]);
  // Modo Avance draws its picked work the same way (José 28/11: no grey dashes there either).
  const linesWork = avance.on ? avance.workId : layer.workId;
  const lines = useMemo(() => layerMapLinesOf({ map, view: drawn.view, filter, workId: linesWork, rows: avance.on ? NO_ROWS : layer.summary?.streets ?? NO_ROWS, hidden: !avance.on && Boolean(linesWork && mapLayers.layers.works.includes(linesWork)) }), [map, drawn.view, filter, linesWork, avance.on, layer.summary, mapLayers.layers]);
  // «Programado» off leaves only what is done (Portal's field layer).
  const planned = isLayerOn(mapLayers.layers, 'field', 'planned');
  const layered = useMemo(() => ({ ...drawn.view, planned: planned ? lines.planned : NO_LINES, done: lines.done }), [drawn.view, lines, planned]);
  // José 26/12 (pm-04/pm-05): where each tramo starts and ends; the one picked in the sheet, zoomed in.
  const shownIds = useMemo(() => view.streets.map((street) => street.id), [view]);
  const tramos = useBoardTramos(map.streets, shownIds, layer.summary?.streets);
  // «Hasta hoy», the work and the days moved here from the top of the map (José 28/11), with the legend.
  const controls = <><MapFilters map={map} view={view} filter={filter} onFilter={setFilter} /><MapDayChips options={mapDays.options} day={mapDays.day} onDay={mapDays.setDay} /><MapLegendCard view={view} defined={definedStreetIdsOf(map).size} /></>;
  const layersNode = mapLayers.open ? <MapLayersPanel map={map} view={view} filter={filter} units={showsUnitPins(map, filter) ? pista.pins.length : 0} layers={mapLayers.layers} onToggle={mapLayers.toggle} controls={controls} photos={photoLayer.available ? { count: photoLayer.count, shown: photoLayer.shown, onToggle: photoLayer.toggle, reports: photoLayer.reports, onToggleReport: photoLayer.toggleReport } : undefined} /> : null;
  const avancePanel = avance.on && editMap && (wide || avance.target) ? <AvancePanel map={map} target={avance.target} manual={avance.manual} send={editMap} undoable={avance.target ? undoableOf(byApprove.list, avance.target.streetId, avance.target.workId) : null} onUndo={byApprove.undo} /> : null;
  const layerCreated = (id: string, paint: boolean) => {
    const from = newLayer;
    setNewLayer(null);
    if (paint) { avance.exit(); setLayers('works'); brushing.setBrush({ kind: 'work', id }); }
    else if (from === 'avance') avance.pick(id);
    else setFilter({ workId: id });
  };
  const newLayerPanel = newLayer && editMap ? <NewLayer map={map} send={editMap} onCreated={layerCreated} onClose={() => setNewLayer(null)} /> : null;
  const other = newLayerPanel ?? avancePanel ?? deletedPanel ?? layersPanel ?? sidePanel ?? streetPanel;
  const onLayerRecord = editMap && target.kind !== 'none' ? record : undefined;
  // A phone (design ma01, José 28/11): the layer's peek opens with the map; «Capas y leyenda» only from its button.
  const [sheet, setSheet] = useState<MapSheet>(() => initialMapSheet(props.map.works.length));
  const [croquisOpen, setCroquisOpen] = useState(false);
  // The zoom and «Mi ubicación» rise over the phone's sheet instead of hiding under it (José 28/11).
  const sheetRef = useRef<HTMLElement>(null);
  const sheetHeight = useHeight(sheetRef);
  const canvasTramos = useMemo(() => ({ ...tramos.map, sheetPx: wide ? 0 : sheetHeight }), [tramos.map, wide, sheetHeight]);
  const { summary } = layer;
  const cards = useWorkCards(map, byApprove.list, layer.workId, filter);
  // José 30/12: the works slide in the card under the map, with «Recorrer obra» and «Registrar avance».
  const cardActions = <CardActions onField={() => setWalking(true)} onRecord={onLayerRecord} />;
  const carousel = cards.length ? <WorkCarousel cards={cards} onPick={(id) => pickLayer(id)} wide={wide} /> : undefined;
  const sheetTramos = { rows: tramos.rows, picked: tramos.picked, onPick: tramos.pick, onBack: tramos.clear, onRecord: onLayerRecord ? (row: { streetId: string }) => setRecording({ streetId: row.streetId, workId: layer.workId }) : undefined };
  const layerHead = (expanded: boolean) => (summary ? <LayerSheet summary={summary} latest={layer.latest} badge={props.badge} onRecord={onLayerRecord} expanded={expanded} onExpand={wide ? undefined : () => setSheet(expandLayerSheet)} tramos={sheetTramos} carousel={carousel} actions={cardActions} /> : undefined);
  const peek = !wide && !other && sheet === 'peek' && summary;
  // José 28/11: the X folds the peek down to its one action, which keeps floating over the map.
  const folded = !wide && !other && sheet === 'min' && summary;
  const narrowLayers = !wide && sheet === 'layers' ? layersNode : null;
  // The panel stays mounted under the peek, so what waits approval is still drawn (José 20/11).
  const detailHidden = Boolean(peek || folded || (narrowLayers && summary));
  const detail = <div className={detailHidden ? 'hidden' : 'contents'}><WorkMapPanel head={detailHidden ? HEAD_UNDER_PEEK : layerHead(true)} view={view} groups={groups} filter={filter} badge={props.badge} top={top} items={picks.items} layers={wide ? layersNode : summary ? null : narrowLayers} scrolls={wide} deleteStreet={props.deleteStreet} onOpenStreet={(id) => openStreet(id)} /></div>;
  const action = summary ? <div className="p-4 pt-1">{cardActions}</div> : null;
  const panel = other ?? <>{peek ? <div className="p-4 pt-1">{layerHead(false)}</div> : null}{folded ? action : null}{narrowLayers && summary ? narrowLayers : null}{detail}</>;
  // A new stage or tramo: the picked tramo of the sheet goes (it may not be in sight any more).
  const pickFilter = (next: WorkMapFilter) => { tramos.clear(); setFilter(next); };
  // «+ Nuevo tramo» opens the editor with the stage picked over the map (prototype: «+ Nuevo tramo en Etapa 1»).
  const addTramo = props.onDraw ? () => props.onDraw?.(filter.stageId) : undefined;
  const pickLayer = (id: string) => { tramos.clear(); setChosenLayer(id); setSheet(sheetForLayerPick); if (filter.workId) setFilter(workMapWorkFilter(filter, id)); };
  const sheetShown = wide || sheet !== null || Boolean(other);
  const showLayers = () => {
    setSide(null); setLayers(null); setStreetId(null);
    if (wide) { mapLayers.setOpen((shown) => !shown); return; }
    const next = toggleLayersSheet(sheet, Boolean(action));
    setSheet(next);
    mapLayers.setOpen(next === 'layers');
  };
  const closeSheet = () => { setNewLayer(null); avance.closeStreet(); setSheet(other ? sheet : collapseSheet(sheet, Boolean(action))); setSide(null); closeLayers(); setStreetId(null); setSeeingDeleted(false); };
  // «+ Etapa» (José 30/12): the stages' panel, to create, rename or delete one and paint its streets.
  const addStage = editMap ? () => pick('stages') : undefined;
  const pick = (key: Exclude<MapMoreKey, 'open'>) => {
    if (key === 'share' || key === 'export' || key === 'offline') toggleSide(key);
    else if (key === 'screen') (expanded ? close : open)();
    else if (key === 'draw') props.onDraw?.();
    else if (key === 'area') props.onArea?.();
    else if (key === 'record') onLayerRecord?.();
    else if (key === 'avance') openAvance();
    else if (key === 'croquis') setCroquisOpen(true);
    else if (key === 'edit') { setSheet(null); setSide(null); closeLayers(); setStreetId(null); setSeeingDeleted(false); edit.open(); }
    else if (key === 'stages' || key === 'works') { setSide(null); brushing.setBrush(null); setLayers((shown) => (shown === key ? null : key)); }
    else setSeeingDeleted((shown) => !shown);
  };
  const openAvance = () => { setSheet(null); setSide(null); closeLayers(); setStreetId(null); setSeeingDeleted(false); avance.open(); };
  const tools: ToolProps = { pageUrl, expanded, dots: layerPillDotsOf(map.works, mapLayers.layers), layersOpen: wide ? mapLayers.open : sheet === 'layers', onLayersPanel: showLayers, onPick: pick, draws: Boolean(props.onDraw), edits: Boolean(editMap), admin: Boolean(props.admin && editMap), record: Boolean(onLayerRecord) && !summary };
  const notice = props.notice ? <p role="status" data-testid="mapa-aviso" className="pointer-events-auto rounded-xl border border-primary/30 bg-surface px-3 py-2 text-[13px] font-semibold text-on-surface shadow-md">{props.notice}</p> : null;
  const layerChips = carousel ? null : <LayerChips testPrefix="mapa-capa" chips={layer.chips} onPick={pickLayer} />;
  return (
    <div ref={holder} data-testid="mapa-servicio" data-expanded={expanded} data-wide={wide} className={`flex flex-col overflow-hidden bg-background ${expanded ? 'fixed inset-0 z-50' : 'min-h-0 flex-1'}`}>
      {props.head ? <header className={`${MAP_HEAD_BAR} relative z-20 pb-3`}><div className="min-w-0 flex-1">{props.head}</div></header> : null}
      <div className={wide ? 'flex min-h-0 flex-1' : 'relative flex min-h-0 flex-1 flex-col'}>
        <div className={`relative min-h-[320px] overflow-hidden bg-surface-variant ${wide ? 'min-w-0 flex-1' : 'flex-1'}`}>
          <MapTramosContext.Provider value={canvasTramos}>
          <Suspense fallback={<div data-testid="mapa-cargando-lienzo" className="absolute inset-0 animate-pulse bg-surface-variant" />}>
            <WorkMapCanvas follow={map.streets} controlsInset={wide || other || !isShortSheet(sheet) ? 0 : sheetHeight} view={layered} labels={lines.labels} expanded={expanded} stations={stations} bare={lines.base} marks={drawn.marks} observations={drawn.observations} selected={picks.selected} onSelect={picks.setSelected} onCardPhoto={(photo, all) => picks.openPhoto(photo, all)} focus={picks.focus} pins={photoLayer.shown ? photoPins : unitPins} onPin={photoLayer.shown ? photoLayer.openPin : undefined} stretches={edit.on ? edit.lines : brushing.brush ? brushing.lines : avance.on ? avance.lines : stretches} onTap={edit.on ? edit.tap : brushing.brush ? (place) => void brushing.tap(place) : avance.on ? avance.tap : undefined} handles={avance.on ? avance.manual.handles : undefined} onHandleDrop={avance.on ? avance.manual.drop : undefined} />
          </Suspense>
          </MapTramosContext.Provider>
          {brushing.brush ? <BrushBand title={brushTitle(map, brushing.brush)} label={brushing.label} error={brushing.error} canUndo={brushing.canUndo} onUndo={() => void brushing.undo()} onDone={() => brushing.setBrush(null)} /> : null}
          {avance.on && editMap ? <AvanceTop mode={avance} title={props.title} onNewLayer={() => setNewLayer('avance')} /> : null}
          {edit.on ? <><MapEditTop mode={edit} /><MapEditFoot mode={edit} map={map} draws={Boolean(props.onDraw)} /></> : null}
          {brushing.brush || avance.on || edit.on ? null : <MapTop tools={tools} wide={wide} chips={layerChips} stagePickers={hasStagePickers(map, filter) || addStage ? <MapStagePickers map={map} filter={filter} onFilter={pickFilter} withTramo={wide || !splitsStagePickers(map, filter)} onAddStage={addStage} onEdit={props.onEditStreet} onAdd={addTramo} /> : null} tramoBelow={!wide && splitsStagePickers(map, filter) ? <MapTramoSelect map={map} filter={filter} onFilter={pickFilter} onEdit={props.onEditStreet} onAdd={addTramo} /> : null} stageNote={<MapStageEmptyNote map={map} filter={filter} />} notice={notice} />}
        </div>
        <aside ref={sheetRef} data-testid="mapa-panel" data-open={sheetShown} className={wide ? 'm-3 ml-0 flex w-[380px] shrink-0 flex-col overflow-hidden rounded-2xl border border-outline/15 bg-surface shadow-lg xl:w-[400px]' : `absolute inset-x-0 bottom-0 z-30 flex flex-col overflow-y-auto rounded-t-3xl border-t border-outline/15 bg-surface shadow-[0_-8px_24px_rgb(0_0_0/0.12)] ${brushing.brush ? 'max-h-[40%]' : 'max-h-[72%]'} ${sheetShown ? '' : 'hidden'}`}>
          {wide ? null : <SheetTop onClose={folded ? undefined : closeSheet} onGrow={(peek || folded) && !other ? () => setSheet(expandLayerSheet) : undefined} />}
          {panel}
        </aside>
      </div>
      {photoLayer.viewer}
      {picks.viewer}
      {editMap && croquisOpen ? <ServiceCroquisFrame send={editMap} title={props.title} onClose={() => { setCroquisOpen(false); props.reload?.(); }} /> : null}
      {walking ? <WalkMapWeb canvas={{ follow: map.streets, view: layered, labels: lines.labels, stations, bare: lines.base, marks: drawn.marks, observations: drawn.observations, selected: picks.selected, onSelect: picks.setSelected, onCardPhoto: (photo, all) => picks.openPhoto(photo, all), pins: photoLayer.shown ? photoPins : unitPins, onPin: photoLayer.shown ? photoLayer.openPin : undefined, stretches }} offline={offline.state} send={editMap} onClose={() => setWalking(false)} /> : null}
      {editMap && recording ? <ManualProgress map={map} streetId={recording.streetId} send={editMap} uploadPhoto={props.uploadPhoto} workId={recording.workId} onUndo={(id) => byApprove.undo(id).then((failure) => { if (!failure) props.reload?.(); return failure; })} onDone={() => { setRecording(null); byApprove.reload(); }} /> : null}
    </div>
  );
}

import { FORMS_LEVEL } from './appForms.js';
import { fieldMarkProblem, fieldMarkRequest, markDeleteRequest, type MarkFix, type WorkMarkWrite } from './fieldMarks.js';
import type { WorkMap, WorkMapLine, WorkMapPoint } from './workMap.js';
import { BRUSH_NO_EDIT, BRUSH_OFF_STREET, brushLinesOf, streetAtTap } from './workMapBrush.js';
import { markLabel, markName, type WorkMapMark } from './workMapMarks.js';
import { nextStageName } from './stageEnds.js';
import { startBrushQueue, type BrushQueue } from './workBrushQueue.js';
import { sendWorkRestore, type WorkRestoreRequest } from './workDeleted.js';
import { sendWorkStage, workStageRequest, type MapEditSend } from './workScopeDraft.js';

/**
 * «Editar mapa» (José 30/12, prototype «Mapa: Avance y Campo»): one bar over the map with everything that is drawn
 * on the plan, instead of five entries of «⋯». Tramo opens the tramo editor; the five mark tools drop a mark where
 * she taps or where she stands; Etapa moves the tapped tramo to a stage with the brush; Quitar takes a street or a
 * mark off the project (Portal keeps it in «Borrados»). Every step of the session goes back with «Deshacer». PURE:
 * the APK and the web draw the bar; the marks leave as each platform sends them (the field queue on the phone).
 */
export type MapEditTool = 'calle' | 'giba' | 'buzon' | 'poste' | 'bocacalle' | 'sardinel' | 'etapa' | 'quitar';
const MARK_TOOLS = ['giba', 'buzon', 'poste', 'bocacalle', 'sardinel'] as const;
type MarkTool = (typeof MARK_TOOLS)[number];
const FEMININE = new Set<string>(['giba', 'bocacalle']);

export const isMarkTool = (tool: MapEditTool | null): tool is MarkTool => (MARK_TOOLS as readonly string[]).includes(tool ?? '');

export const MAP_EDIT_TOOLS: ReadonlyArray<{ id: MapEditTool; label: string }> = [
  { id: 'calle', label: 'Tramo' },
  ...MARK_TOOLS.map((id) => ({ id, label: markLabel(id) })),
  { id: 'etapa', label: 'Etapa' },
  { id: 'quitar', label: 'Quitar' },
];

const withArticle = (type: string): string => `${FEMININE.has(type) ? 'la' : 'el'} ${markLabel(type).toLowerCase()}`;
const addedWord = (type: string): string => (FEMININE.has(type) ? 'agregada' : 'agregado');

export const MAP_EDIT_TEXTS = {
  title: 'Editar mapa',
  done: 'Listo',
  undo: 'Deshacer',
  idle: 'Elige qué agregar o toca algo del mapa para verlo.',
  mark: (type: string) => `Toca el mapa donde está ${withArticle(type)}, o usa tu punto azul.`,
  here: 'En mi ubicación',
  waitingFix: 'Esperando el GPS…',
  stage: 'Toca un tramo para pasarlo a:',
  noStages: 'Todavía no hay etapas: crea una para pasarle tramos.',
  newStage: '+ Nueva etapa',
  stageCreated: (name: string) => `${name} creada · ya está en la fila de etapas`,
  remove: 'Toca la calle o el dibujo que ya no va en el proyecto.',
  offRemove: 'Ahí no hay una calle ni un dibujo de la obra.',
  removeAsk: (phrase: string) => `¿Quitar ${phrase} del proyecto?`,
  removeHint: 'Queda en «Borrados» para volver a ponerlo.',
  removeAction: 'Quitar del proyecto',
  cancel: 'Cancelar',
  removed: (phrase: string) => `Se quitó ${phrase} del proyecto · arriba puedes deshacer`,
  added: (type: string) => `${markLabel(type)} ${addedWord(type)} · arriba puedes deshacer`,
  painted: 'Tramo pasado de etapa · arriba puedes deshacer',
  undone: 'Deshecho',
} as const;

/** What the hint above the tools says for the tool in hand. */
export function mapEditHint(tool: MapEditTool | null, hasStages: boolean): string {
  if (isMarkTool(tool)) return MAP_EDIT_TEXTS.mark(tool);
  if (tool === 'etapa') return hasStages ? MAP_EDIT_TEXTS.stage : MAP_EDIT_TEXTS.noStages;
  if (tool === 'quitar') return MAP_EDIT_TEXTS.remove;
  return MAP_EDIT_TEXTS.idle;
}

/** A street or a mark of the plan that «Quitar» takes off; `phrase` is how the question names it. */
export type EditTarget = { kind: 'mark' | 'street'; id: string; phrase: string };

const EARTH_M = 40075016.686;
/** A finger covers about this many screen pixels: a mark under it is the one she meant. */
const FINGER_PX = 22;
const REACH_MIN_M = 4;
const REACH_MAX_M = 60;
const REACH_NO_ZOOM_M = 15;

/** How far from a mark a tap still means that mark, from the map's zoom (MapLibre's tiles are 512 px). */
export function markReachM(zoom: number | undefined, lat: number): number {
  if (zoom === undefined) return REACH_NO_ZOOM_M;
  const perPx = (EARTH_M * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
  return Math.min(REACH_MAX_M, Math.max(REACH_MIN_M, perPx * FINGER_PX));
}

const metersBetween = (a: WorkMapPoint, b: WorkMapPoint): number => {
  const dy = (a.lat - b.lat) * 110540;
  const dx = (a.lng - b.lng) * 111320 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot(dx, dy);
};

/** The phrase that names a mark in the question: «la giba», «el buzón», or its own note between quotes. */
export function markPhrase(mark: Pick<WorkMapMark, 'type' | 'note'>): string {
  return (MARK_TOOLS as readonly string[]).includes(mark.type) ? withArticle(mark.type) : `«${markName(mark)}»`;
}

/**
 * What «Quitar» finds under a tap: the nearest mark of one point within reach first (a mark sits on a street),
 * then the street of the work under the finger; null when there is neither.
 */
export function removeTargetAt(map: Pick<WorkMap, 'streets'>, marks: readonly WorkMapMark[], place: WorkMapPoint, zoom?: number): EditTarget | null {
  const reach = markReachM(zoom, place.lat);
  const near = marks.flatMap((mark) => (mark.shape.kind === 'symbol' ? [{ mark, distanceM: metersBetween(mark.shape.at, place) }] : [])).filter((one) => one.distanceM <= reach);
  near.sort((left, right) => left.distanceM - right.distanceM);
  const mark = near[0]?.mark;
  if (mark) return { kind: 'mark', id: mark.id, phrase: markPhrase(mark) };
  const streetId = streetAtTap(map, place);
  const street = streetId ? map.streets.find((one) => one.id === streetId) : undefined;
  return street ? { kind: 'street', id: street.id, phrase: street.name || 'la calle' } : null;
}

/** «Deshacer» of a «Quitar»: Portal brings the street or the mark back from «Borrados». */
export const editRestoreRequest = (target: EditTarget): WorkRestoreRequest =>
  ({ kind: 'work_restore', ...(target.kind === 'mark' ? { mark_id: target.id } : { street_id: target.id }), forms: FORMS_LEVEL });

type Step = { kind: 'mark'; id: string } | { kind: 'remove'; target: EditTarget } | { kind: 'paint'; stageId: string };
export type MapEditSnapshot = { tool: MapEditTool | null; stageId: string | null; asking: EditTarget | null; notice: string | null; error: string | null; busy: boolean; canUndo: boolean };
export const MAP_EDIT_IDLE: MapEditSnapshot = { tool: null, stageId: null, asking: null, notice: null, error: null, busy: false, canUndo: false };

export type MapEditorDeps = {
  map: WorkMap;
  /** The stage picked on the map when the bar opened: Etapa and Tramo start with it. */
  stageId?: string;
  /** The marks as she sees them (with what waits on the phone), for «Quitar». */
  marks?: readonly WorkMapMark[];
  /** The map's door as it is now; none means no permission to edit. */
  send: () => MapEditSend | undefined;
  /** A mark's write: by the field queue on the phone (with or without signal), straight to Portal on the web. Resolves to the refusal, or null. */
  writeMark: (request: WorkMarkWrite, key: string) => Promise<string | null>;
  removeStreet: (streetId: string) => Promise<string | null>;
  /** «Tramo»: the tramo editor, with the stage in hand. */
  drawStreet: (stageId?: string) => void;
  reload: () => void;
  newEntryId: () => string;
  onChange: (snapshot: MapEditSnapshot) => void;
};

export type MapEditor = {
  pick: (tool: MapEditTool) => void;
  pickStage: (stageId: string) => void;
  /** A tap on the map; only the mark tools, Etapa and Quitar take taps. */
  tap: (place: WorkMapPoint, zoom?: number) => void;
  /** «En mi ubicación»: the mark in hand where she stands. */
  markHere: (fix: MarkFix | null) => void;
  newStage: () => void;
  confirmRemove: () => void;
  cancelRemove: () => void;
  undo: () => void;
  mapChanged: (map: WorkMap, marks?: readonly WorkMapMark[]) => void;
  /** The map as she sees it: Portal's, with the stage taps on top. */
  mapOf: (map: WorkMap) => WorkMap;
  /** The tramos already in the stage in hand, painted while Etapa is on. */
  lines: (map: WorkMap) => WorkMapLine[];
  takesTaps: () => boolean;
  snapshot: () => MapEditSnapshot;
};

type EditorState = Omit<MapEditSnapshot, 'canUndo'>;
type Core = {
  deps: MapEditorDeps;
  now: { map: WorkMap; marks: readonly WorkMapMark[]; pendingStage: string | null; own: EditorState };
  history: Step[];
  set: (change: Partial<EditorState>) => void;
  queueOf: (stageId: string) => BrushQueue;
  queues: () => BrushQueue[];
  mapOf: (map: WorkMap) => WorkMap;
  settle: (step: Step, sent: Promise<string | null>, notice: string) => void;
  snapshot: () => MapEditSnapshot;
};

function editorCore(deps: MapEditorDeps): Core {
  const now: Core['now'] = { map: deps.map, marks: deps.marks ?? deps.map.marks ?? [], pendingStage: null, own: { ...MAP_EDIT_IDLE, stageId: deps.stageId ?? deps.map.stages[0]?.id ?? null } };
  const history: Step[] = [];
  const brushes = new Map<string, BrushQueue>();
  const queues = () => [...brushes.values()];
  const snapshot = (): MapEditSnapshot => {
    const active = now.own.stageId ? brushes.get(now.own.stageId)?.snapshot() : undefined;
    return { ...now.own, error: now.own.error ?? active?.error ?? null, busy: now.own.busy || queues().some((queue) => queue.snapshot().busy), canUndo: history.length > 0 };
  };
  const emit = () => deps.onChange(snapshot());
  const set = (change: Partial<EditorState>) => {
    now.own = { ...now.own, ...change };
    emit();
  };
  const queueOf = (stageId: string): BrushQueue => {
    const known = brushes.get(stageId);
    if (known) return known;
    const queue = startBrushQueue({ brush: { kind: 'stage', id: stageId }, map: now.map, send: deps.send, newEntryId: deps.newEntryId, onChange: emit });
    brushes.set(stageId, queue);
    return queue;
  };
  // A step that Portal refused leaves the history: «Deshacer» never undoes what did not happen.
  const settle = (step: Step, sent: Promise<string | null>, notice: string) => {
    history.push(step);
    set({ notice, error: null });
    void sent.then((refusal) => {
      if (!refusal) return;
      const at = history.lastIndexOf(step);
      if (at >= 0) history.splice(at, 1);
      set({ notice: null, error: refusal });
    });
  };
  return { deps, now, history, set, queueOf, queues, mapOf: (from) => queues().reduce((drawn, queue) => queue.mapOf(drawn), from), settle, snapshot };
}

/** The tools and what a tap does with the one in hand. */
function toolActions(core: Core): Pick<MapEditor, 'pick' | 'pickStage' | 'tap' | 'markHere' | 'lines' | 'takesTaps'> {
  const { deps, now, set } = core;
  const addMark = (type: string, fix: MarkFix) => {
    const id = deps.newEntryId();
    core.settle({ kind: 'mark', id }, deps.writeMark(fieldMarkRequest(type, fix, '', id), id), MAP_EDIT_TEXTS.added(type));
  };
  const paint = (place: WorkMapPoint) => {
    const { stageId } = now.own;
    if (!stageId) return set({ error: MAP_EDIT_TEXTS.noStages, notice: null });
    if (!deps.send()) return set({ error: BRUSH_NO_EDIT, notice: null });
    if (!streetAtTap(core.mapOf(now.map), place)) return set({ error: BRUSH_OFF_STREET, notice: null });
    core.queueOf(stageId).tap(place);
    core.history.push({ kind: 'paint', stageId });
    return set({ notice: MAP_EDIT_TEXTS.painted, error: null });
  };
  return {
    pick: (tool) => {
      if (tool !== 'calle') return set({ tool: now.own.tool === tool ? null : tool, asking: null, notice: null, error: null });
      deps.drawStreet(now.own.stageId ?? undefined);
      return set({ tool: null, asking: null, notice: null, error: null });
    },
    pickStage: (stageId) => set({ stageId, error: null }),
    tap: (place, zoom) => {
      const { tool } = now.own;
      if (isMarkTool(tool)) return addMark(tool, { lat: place.lat, lng: place.lng, accuracyM: null });
      if (tool === 'etapa') return paint(place);
      if (tool !== 'quitar') return undefined;
      const target = removeTargetAt(core.mapOf(now.map), now.marks, place, zoom);
      return set(target ? { asking: target, error: null, notice: null } : { asking: null, error: MAP_EDIT_TEXTS.offRemove, notice: null });
    },
    markHere: (fix) => {
      const { tool } = now.own;
      if (!isMarkTool(tool)) return undefined;
      const problem = fieldMarkProblem(tool, fix, '');
      if (problem || !fix) return set({ error: problem ?? MAP_EDIT_TEXTS.waitingFix, notice: null });
      return addMark(tool, fix);
    },
    lines: (from) => (now.own.tool === 'etapa' && now.own.stageId ? brushLinesOf(core.mapOf(from), { kind: 'stage', id: now.own.stageId }) : []),
    takesTaps: () => isMarkTool(now.own.tool) || now.own.tool === 'etapa' || now.own.tool === 'quitar',
  };
}

/** What changes the plan beyond a tap: a new stage, «Quitar» confirmed, «Deshacer», and Portal's map coming back. */
function changeActions(core: Core): Pick<MapEditor, 'newStage' | 'confirmRemove' | 'cancelRemove' | 'undo' | 'mapChanged'> {
  const { deps, now, set } = core;
  const restore = async (target: EditTarget): Promise<string | null> => {
    const send = deps.send();
    if (!send) return BRUSH_NO_EDIT;
    const result = await send(editRestoreRequest(target), sendWorkRestore);
    if (result.ok) deps.reload();
    return result.ok ? null : result.message;
  };
  const undoStep = (step: Step): Promise<string | null> => {
    if (step.kind === 'paint') {
      core.queueOf(step.stageId).undo();
      return Promise.resolve(null);
    }
    return step.kind === 'mark' ? deps.writeMark(markDeleteRequest(step.id), deps.newEntryId()) : restore(step.target);
  };
  return {
    newStage: () => {
      const send = deps.send();
      if (!send) return set({ error: BRUSH_NO_EDIT });
      const name = nextStageName(now.map.stages);
      set({ busy: true, error: null });
      return void send(workStageRequest(name), sendWorkStage).then((result) => {
        if (!result.ok) return set({ busy: false, error: result.message });
        now.pendingStage = name;
        set({ busy: false, notice: MAP_EDIT_TEXTS.stageCreated(name) });
        return deps.reload();
      });
    },
    confirmRemove: () => {
      const target = now.own.asking;
      if (!target) return;
      set({ asking: null });
      core.settle({ kind: 'remove', target }, target.kind === 'mark' ? deps.writeMark(markDeleteRequest(target.id), deps.newEntryId()) : deps.removeStreet(target.id), MAP_EDIT_TEXTS.removed(target.phrase));
    },
    cancelRemove: () => set({ asking: null }),
    undo: () => {
      const step = core.history.pop();
      if (!step) return;
      set({ notice: MAP_EDIT_TEXTS.undone, error: null });
      void undoStep(step).then((refusal) => (refusal ? set({ notice: null, error: refusal }) : undefined));
    },
    mapChanged: (next, nextMarks) => {
      now.map = next;
      now.marks = nextMarks ?? next.marks ?? [];
      core.queues().forEach((queue) => queue.mapChanged(next));
      const wanted = now.pendingStage?.toLowerCase();
      const created = wanted ? next.stages.find((stage) => stage.name.trim().toLowerCase() === wanted) : undefined;
      if (created) now.pendingStage = null;
      const stageId = created?.id ?? (now.own.stageId ? null : next.stages[0]?.id);
      if (stageId) set({ stageId });
    },
  };
}

export function createMapEditor(deps: MapEditorDeps): MapEditor {
  const core = editorCore(deps);
  return { ...toolActions(core), ...changeActions(core), mapOf: core.mapOf, snapshot: core.snapshot };
}

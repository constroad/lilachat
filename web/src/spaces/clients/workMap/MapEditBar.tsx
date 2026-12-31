import { useEffect, useRef, useState } from 'react';
import { CircleMinus, Layers, LocateFixed, Plus, Route, Undo2, type LucideIcon } from 'lucide-react';
import { createMapEditor, isMarkTool, MAP_EDIT_IDLE, MAP_EDIT_TEXTS, MAP_EDIT_TOOLS, mapEditHint, markGlyphSvg, sendFieldMark, type MapEditor, type MapEditSend, type MapEditSnapshot, type MapEditTool, type MarkFix, type WorkMap, type WorkMapLine, type WorkMapPoint } from '@lilachat/shared';
import { useWatchedFix } from './fieldFollowWeb';
import type { StreetDeleteSend } from './StreetDelete';

const TOOL_ICONS: Partial<Record<MapEditTool, LucideIcon>> = { calle: Route, etapa: Layers, quitar: CircleMinus };
const GLYPH_PX = 26;
const glyphOf = (type: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markGlyphSvg(type, GLYPH_PX))}`;
const CARD = 'pointer-events-auto rounded-3xl border border-outline/15 bg-surface shadow-lg';
const CHIP = 'flex min-h-10 items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold';

export type MapEditDeps = { map: WorkMap; send?: MapEditSend; deleteStreet?: StreetDeleteSend; stageId?: string; onDraw?: (stageId?: string) => void; reload?: () => void };
export type MapEditMode = { on: boolean; open: () => void; close: () => void; editor: MapEditor; state: MapEditSnapshot; lines: WorkMapLine[]; tap?: (place: WorkMapPoint, roads: unknown, zoom?: number) => void };

/** «Editar mapa» on the web runs on the board's own map: a mark goes straight to Portal, and the map loads again. */
export function useMapEdit(deps: MapEditDeps): MapEditMode {
  const latest = useRef(deps);
  latest.current = deps;
  const [on, setOn] = useState(false);
  const [state, setState] = useState<MapEditSnapshot>(MAP_EDIT_IDLE);
  const [editor] = useState(() => createMapEditor({
    map: deps.map,
    stageId: deps.stageId,
    send: () => latest.current.send,
    writeMark: async (request) => {
      const result = await latest.current.send?.(request, sendFieldMark);
      if (result?.ok) latest.current.reload?.();
      return !result || result.ok ? null : result.message;
    },
    removeStreet: async (streetId) => {
      const result = await latest.current.deleteStreet?.(streetId);
      return !result || result.ok ? null : result.message;
    },
    drawStreet: (stageId) => {
      setOn(false);
      latest.current.onDraw?.(stageId);
    },
    reload: () => latest.current.reload?.(),
    newEntryId: () => crypto.randomUUID(),
    onChange: setState,
  }));
  useEffect(() => {
    editor.mapChanged(deps.map);
  }, [editor, deps.map]);
  const takes = on && editor.takesTaps();
  return { on, open: () => setOn(true), close: () => setOn(false), editor, state, lines: on ? editor.lines(deps.map) : [], tap: takes ? (place, _roads, zoom) => editor.tap(place, zoom) : undefined };
}

/** «Listo», the title and «Deshacer», where the map's own tools were. */
export function MapEditTop(props: { mode: MapEditMode }) {
  const { editor, state } = props.mode;
  return (
    <div data-testid="mapa-editar-arriba" className={`${CARD} absolute inset-x-3 top-3 z-20 flex items-center gap-2 px-2 py-1.5 sm:right-auto sm:w-[600px]`}>
      <button type="button" data-testid="mapa-editar-listo" onClick={props.mode.close} className="h-10 rounded-full bg-primary px-5 text-[15px] font-bold text-on-primary">{MAP_EDIT_TEXTS.done}</button>
      <b className="flex-1 text-center text-[16px] text-on-surface">{MAP_EDIT_TEXTS.title}</b>
      <button type="button" data-testid="mapa-editar-deshacer" aria-label={MAP_EDIT_TEXTS.undo} disabled={!state.canUndo} onClick={editor.undo} className="grid h-10 w-10 place-items-center rounded-full text-on-surface hover:bg-background disabled:opacity-40"><Undo2 size={20} /></button>
    </div>
  );
}

function Hint(props: { map: WorkMap; mode: MapEditMode; fix: MarkFix | null }) {
  const { editor, state } = props.mode;
  const message = state.error ?? state.notice;
  return (
    <div data-testid="mapa-editar-pista" className={`${CARD} grid gap-2 p-3`}>
      <p className="text-[14px] font-semibold text-on-surface">{mapEditHint(state.tool, props.map.stages.length > 0)}</p>
      {isMarkTool(state.tool) ? <button type="button" data-testid="mapa-editar-aqui" onClick={() => editor.markHere(props.fix)} className={`${CHIP} justify-self-start bg-primary text-on-primary`}><LocateFixed size={16} />{props.fix ? MAP_EDIT_TEXTS.here : MAP_EDIT_TEXTS.waitingFix}</button> : null}
      {state.tool === 'etapa' ? (
        <div className="flex flex-wrap gap-2">
          {props.map.stages.map((stage) => <button key={stage.id} type="button" data-testid={`mapa-editar-etapa-${stage.id}`} aria-pressed={state.stageId === stage.id} onClick={() => editor.pickStage(stage.id)} className={`${CHIP} ${state.stageId === stage.id ? 'bg-primary text-on-primary' : 'bg-background text-on-surface'}`}>{stage.name}</button>)}
          <button type="button" data-testid="mapa-editar-nueva-etapa" disabled={state.busy} onClick={editor.newStage} className={`${CHIP} bg-background text-primary`}><Plus size={14} />{MAP_EDIT_TEXTS.newStage.replace('+ ', '')}</button>
        </div>
      ) : null}
      {message ? <p data-testid={state.error ? 'mapa-editar-error' : 'mapa-editar-aviso'} role="status" className={`text-[13px] font-semibold ${state.error ? 'text-error' : 'text-on-surface-variant'}`}>{message}</p> : null}
    </div>
  );
}

function RemoveAsk(props: { phrase: string; editor: MapEditor }) {
  return (
    <div data-testid="mapa-editar-quitar-pregunta" role="alertdialog" aria-label={MAP_EDIT_TEXTS.removeAsk(props.phrase)} className={`${CARD} grid gap-2 p-4`}>
      <p className="text-[16px] font-bold text-on-surface">{MAP_EDIT_TEXTS.removeAsk(props.phrase)}</p>
      <p className="text-[14px] text-on-surface-variant">{MAP_EDIT_TEXTS.removeHint}</p>
      <div className="flex gap-2">
        <button type="button" data-testid="mapa-editar-quitar-no" onClick={props.editor.cancelRemove} className="h-11 flex-1 rounded-xl bg-background text-[15px] font-semibold text-on-surface">{MAP_EDIT_TEXTS.cancel}</button>
        <button type="button" data-testid="mapa-editar-quitar-si" onClick={props.editor.confirmRemove} className="h-11 flex-1 rounded-xl bg-error text-[15px] font-bold text-on-primary">{MAP_EDIT_TEXTS.removeAction}</button>
      </div>
    </div>
  );
}

/** The hint of the tool in hand over the tools (4 a row on a phone, the 8 in one row from a tablet up). */
export function MapEditFoot(props: { mode: MapEditMode; map: WorkMap; draws: boolean }) {
  const { editor, state } = props.mode;
  const live = useWatchedFix(isMarkTool(state.tool));
  const fix = live.fix ? { lat: live.fix.point.lat, lng: live.fix.point.lng, accuracyM: live.fix.accuracyM } : null;
  const shown = editor.mapOf(props.map);
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 grid gap-2 sm:right-auto sm:w-[600px]">
      {state.asking ? <RemoveAsk phrase={state.asking.phrase} editor={editor} /> : <Hint map={shown} mode={props.mode} fix={fix} />}
      <div data-testid="mapa-editar-herramientas" className={`${CARD} grid grid-cols-4 gap-0.5 p-2 sm:grid-cols-8`}>
        {MAP_EDIT_TOOLS.filter((tool) => tool.id !== 'calle' || props.draws).map((tool) => {
          const Icon = TOOL_ICONS[tool.id];
          const pressed = state.tool === tool.id;
          const tone = tool.id === 'quitar' ? (pressed ? 'bg-error text-on-primary' : 'bg-background text-error') : pressed ? 'bg-primary text-on-primary' : 'bg-background text-on-surface';
          return (
            <button key={tool.id} type="button" data-testid={`mapa-herramienta-${tool.id}`} aria-pressed={pressed} onClick={() => editor.pick(tool.id)} className="grid justify-items-center gap-1 rounded-2xl py-1.5 text-[12px] font-bold text-on-surface">
              <span className={`grid h-11 w-11 place-items-center rounded-2xl ${tone}`}>{Icon ? <Icon size={20} /> : <img src={glyphOf(tool.id)} alt="" width={GLYPH_PX} height={GLYPH_PX} />}</span>
              {tool.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

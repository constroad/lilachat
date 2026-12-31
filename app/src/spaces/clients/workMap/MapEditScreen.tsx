import { randomUUID } from 'expo-crypto';
import { useContext, useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { CircleMinus, Layers, LocateFixed, Plus, Route, Undo2, type LucideIcon } from 'lucide-react-native';
import { createMapEditor, FIELD_MARK_TEXTS, isMarkTool, MAP_EDIT_IDLE, MAP_EDIT_TEXTS, MAP_EDIT_TOOLS, mapEditHint, workMapView, type MapEditor, type MapEditSend, type MapEditSnapshot, type MapEditTool, type MarkFix, type WorkMap, type WorkMapMark } from '@lilachat/shared';
import { Modal } from '../../../ui/Modal';
import { useColores } from '../../../ui/tema';
import { useMargenes } from '../../../ui/useMargenes';
import { ServiceScopeContext } from '../serviceScope';
import { MAP_SHADOW } from './MapFloating';
import { markImageOf } from './markImages';
import { enqueueMarkWrite } from './markJobs';
import { MapContexts, useMapContexts } from './mapContexts';
import type { StreetDeleteSend } from './StreetDelete';
import { useFollowMe } from './useFollowMe';
import { WorkMapSurface } from './WorkMapSurface';

const TOOL_ICONS: Partial<Record<MapEditTool, LucideIcon>> = { calle: Route, etapa: Layers, quitar: CircleMinus };
/** Eight tools in a row once the screen is wide enough (the prototype's tablet). */
const ONE_ROW_MIN_WIDTH = 700;
const TOP_GAP = 8;
const CHIP = 'min-h-[40px] items-center justify-center rounded-full px-4';

export type MapEditProps = { map: WorkMap; marks: readonly WorkMapMark[]; send: MapEditSend; deleteStreet?: StreetDeleteSend; stageId?: string; onDraw?: (stageId?: string) => void; reload?: () => void; onDone: () => void };

/** The editor lives as long as the screen; Portal's map and the queued marks reach it as they change. */
function useEditor(props: MapEditProps): { editor: MapEditor; state: MapEditSnapshot } {
  const scope = useContext(ServiceScopeContext);
  const latest = useRef(props);
  latest.current = props;
  const [state, setState] = useState<MapEditSnapshot>(MAP_EDIT_IDLE);
  const [editor] = useState(() => createMapEditor({
    map: props.map,
    marks: props.marks,
    stageId: props.stageId,
    send: () => latest.current.send,
    // On the phone a mark always leaves by the field queue: the site has no signal more often than not.
    writeMark: async (request, key) => {
      if (!scope) return FIELD_MARK_TEXTS.sendFailed;
      await enqueueMarkWrite(scope, request, key);
      return null;
    },
    removeStreet: async (streetId) => {
      const result = await latest.current.deleteStreet?.(streetId);
      return !result || result.ok ? null : result.message;
    },
    drawStreet: (stageId) => {
      latest.current.onDone();
      latest.current.onDraw?.(stageId);
    },
    reload: () => latest.current.reload?.(),
    newEntryId: randomUUID,
    onChange: setState,
  }));
  useEffect(() => {
    editor.mapChanged(props.map, props.marks);
    return undefined;
  }, [editor, props.map, props.marks]);
  return { editor, state };
}

function ToolButton(props: { id: MapEditTool; label: string; on: boolean; width: string; onPress: () => void }) {
  const colors = useColores();
  const Icon = TOOL_ICONS[props.id];
  const danger = props.id === 'quitar';
  const tint = props.on ? colors['on-primary'] : danger ? colors.error : colors['on-surface'];
  return (
    <Pressable testID={`mapa-herramienta-${props.id}`} accessibilityRole="button" accessibilityState={{ selected: props.on }} onPress={props.onPress} className="items-center gap-1 py-1.5" style={{ width: props.width as `${number}%` }}>
      <View className={`h-11 w-11 items-center justify-center rounded-2xl ${props.on ? (danger ? 'bg-error' : 'bg-primary') : 'bg-background'}`}>
        {Icon ? <Icon size={20} color={tint} /> : <Image source={markImageOf(props.id)} style={{ width: 26, height: 26 }} />}
      </View>
      <Text className="text-[12px] font-bold text-on-surface" numberOfLines={1}>{props.label}</Text>
    </Pressable>
  );
}

/** What the tool in hand wants, with its own buttons: «En mi ubicación» or the stages to pass a tramo to. */
function Hint(props: { map: WorkMap; state: MapEditSnapshot; editor: MapEditor; fix: MarkFix | null }) {
  const colors = useColores();
  const { state, editor } = props;
  const message = state.error ?? state.notice;
  return (
    <View testID="mapa-editar-pista" className="gap-2 rounded-3xl bg-surface p-3" style={MAP_SHADOW}>
      <Text className="text-[14px] font-semibold text-on-surface">{mapEditHint(state.tool, props.map.stages.length > 0)}</Text>
      {isMarkTool(state.tool) ? (
        <Pressable testID="mapa-editar-aqui" accessibilityRole="button" onPress={() => editor.markHere(props.fix)} className={`${CHIP} flex-row gap-2 self-start bg-primary`}>
          <LocateFixed size={16} color={colors['on-primary']} /><Text className="text-[14px] font-bold text-on-primary">{props.fix ? MAP_EDIT_TEXTS.here : MAP_EDIT_TEXTS.waitingFix}</Text>
        </Pressable>
      ) : null}
      {state.tool === 'etapa' ? (
        <View className="flex-row flex-wrap gap-2">
          {props.map.stages.map((stage) => (
            <Pressable key={stage.id} testID={`mapa-editar-etapa-${stage.id}`} accessibilityState={{ selected: state.stageId === stage.id }} onPress={() => editor.pickStage(stage.id)} className={`${CHIP} ${state.stageId === stage.id ? 'bg-primary' : 'bg-background'}`}>
              <Text className={`text-[14px] font-semibold ${state.stageId === stage.id ? 'text-on-primary' : 'text-on-surface'}`}>{stage.name}</Text>
            </Pressable>
          ))}
          <Pressable testID="mapa-editar-nueva-etapa" disabled={state.busy} onPress={editor.newStage} className={`${CHIP} flex-row gap-1 bg-background`}>
            <Plus size={14} color={colors.primary} /><Text className="text-[14px] font-semibold text-primary">{MAP_EDIT_TEXTS.newStage.replace('+ ', '')}</Text>
          </Pressable>
        </View>
      ) : null}
      {message ? <Text testID={state.error ? 'mapa-editar-error' : 'mapa-editar-aviso'} className={`text-[13px] font-semibold ${state.error ? 'text-error' : 'text-on-surface-variant'}`}>{message}</Text> : null}
    </View>
  );
}

/** «Quitar»: the question before a street or a mark leaves the project. */
function RemoveAsk(props: { phrase: string; editor: MapEditor }) {
  return (
    <View testID="mapa-editar-quitar-pregunta" className="gap-2 rounded-3xl bg-surface p-4" style={MAP_SHADOW}>
      <Text className="text-[16px] font-bold text-on-surface">{MAP_EDIT_TEXTS.removeAsk(props.phrase)}</Text>
      <Text className="text-[14px] text-on-surface-variant">{MAP_EDIT_TEXTS.removeHint}</Text>
      <View className="flex-row gap-2">
        <Pressable testID="mapa-editar-quitar-no" onPress={props.editor.cancelRemove} className="h-12 flex-1 items-center justify-center rounded-xl bg-background"><Text className="text-[15px] font-semibold text-on-surface">{MAP_EDIT_TEXTS.cancel}</Text></Pressable>
        <Pressable testID="mapa-editar-quitar-si" onPress={props.editor.confirmRemove} className="h-12 flex-1 items-center justify-center rounded-xl bg-error"><Text className="text-[15px] font-bold text-on-primary">{MAP_EDIT_TEXTS.removeAction}</Text></Pressable>
      </View>
    </View>
  );
}

/**
 * «Editar mapa» (José 30/12, prototype «Mapa: Avance y Campo»): the map full screen with «Listo» and «Deshacer»
 * above, and the tools below: what she taps on the map follows the tool in hand.
 */
export function MapEditScreen(props: MapEditProps) {
  const colors = useColores();
  const margins = useMargenes();
  const { width } = useWindowDimensions();
  const kept = useMapContexts();
  const { editor, state } = useEditor(props);
  const live = useFollowMe(isMarkTool(state.tool));
  const fix = live.fix ? { lat: live.fix.point.lat, lng: live.fix.point.lng, accuracyM: live.fix.accuracyM } : null;
  const [footHeight, setFootHeight] = useState(0);
  const shown = editor.mapOf(props.map);
  const toolWidth = width >= ONE_ROW_MIN_WIDTH ? '12.5%' : '25%';
  return (
    <Modal visible animationType="slide" onRequestClose={props.onDone}>
      <MapContexts kept={kept}>
      <View testID="mapa-editar-completo" className="flex-1 bg-background">
        <WorkMapSurface view={workMapView(shown)} moves marks={props.marks} controlsInset={footHeight} stretches={editor.lines(props.map)} onTap={editor.takesTaps() ? (place, _roads, zoom) => editor.tap(place, zoom) : undefined} />
        <View className="absolute inset-x-3 flex-row items-center gap-2 rounded-full bg-surface px-2 py-1.5" style={[MAP_SHADOW, { top: margins.cabecera + TOP_GAP }]}>
          <Pressable testID="mapa-editar-listo" accessibilityRole="button" onPress={props.onDone} className="h-11 items-center justify-center rounded-full bg-primary px-5"><Text className="text-[15px] font-bold text-on-primary">{MAP_EDIT_TEXTS.done}</Text></Pressable>
          <Text className="flex-1 text-center text-[16px] font-bold text-on-surface">{MAP_EDIT_TEXTS.title}</Text>
          <Pressable testID="mapa-editar-deshacer" accessibilityRole="button" accessibilityLabel={MAP_EDIT_TEXTS.undo} accessibilityState={{ disabled: !state.canUndo }} disabled={!state.canUndo} onPress={editor.undo} className={`h-11 w-11 items-center justify-center rounded-full ${state.canUndo ? '' : 'opacity-40'}`}>
            <Undo2 size={20} color={colors['on-surface']} />
          </Pressable>
        </View>
        <View pointerEvents="box-none" className="absolute inset-x-3 gap-2" style={{ bottom: margins.pie + TOP_GAP }} onLayout={(event) => setFootHeight(event.nativeEvent.layout.height + TOP_GAP)}>
          {state.asking ? <RemoveAsk phrase={state.asking.phrase} editor={editor} /> : <Hint map={shown} state={state} editor={editor} fix={fix} />}
          <View testID="mapa-editar-herramientas" className="flex-row flex-wrap rounded-3xl bg-surface p-2" style={MAP_SHADOW}>
            {MAP_EDIT_TOOLS.filter((tool) => tool.id !== 'calle' || props.onDraw).map((tool) => <ToolButton key={tool.id} id={tool.id} label={tool.label} on={state.tool === tool.id} width={toolWidth} onPress={() => editor.pick(tool.id)} />)}
          </View>
        </View>
      </View>
      </MapContexts>
    </Modal>
  );
}

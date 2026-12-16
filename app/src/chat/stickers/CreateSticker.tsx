import { useContext, useReducer, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Modal } from '../../ui/Modal';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Pencil, Scissors, Send, Smile, Trash2, Type, Undo2, X, CircleDashed } from 'lucide-react-native';
import { BRUSH_SIZES, editSticker, initialEditorState, layersForComposition, maskStroke, photoFrame, STICKER_SIZE, TEXT_COLORS, type BrushSize, type LibrarySticker, type MaskMode, type Point } from '@lilachat/shared';
import { composeSticker } from '../../../modules/subject-cutout/src';
import { useMargenes } from '../../ui/useMargenes';
import { useColores } from '../../ui/tema';
import { StickerCanvas } from './StickerCanvas';
import { CutoutTools } from './CutoutTools';
import { StickerPhotoContext, useStickerCutout } from './useStickerCutout';
import type { ApiOutcome } from './stickersApi';
import { sheetEntering } from './panelEntering';

const EMOJIS = ['😂', '😍', '🔥', '👍', '🎉', '❤️', '😎', '🙏', '💯', '🥳', '😮', '😢', '🤝', '👏', '🚀', '⭐', '😅', '🤣', '😘', '🤔', '👌', '💪', '✅', '🏗️'];
/** Pencil line width, relative to the sticker side (WhatsApp's medium pen). */
const PEN_WIDTH = 0.022;
type Tool = 'none' | 'emoji' | 'pen' | 'cut';
/** How the brush stroke looks while drawing, before the cutout is redone. */
const BRUSH_TRAIL: Record<MaskMode, string> = { erase: 'rgba(239,68,68,0.55)', restore: 'rgba(34,197,94,0.55)' };
/** The canvas takes this share of the room's width (prototype: 250 of a 320 phone), and the dashed outline sits 6 outside it. */
const CANVAS_SHARE = 0.78;
const OUTLINE_GAP = 6;

/** One tool of the bar (One UI, prototype `.tools`): its icon over an 11 label; the chosen one on a light tint. */
function ToolButton(props: { testID: string; label: string; a11y?: string; active?: boolean; disabled?: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable testID={props.testID} accessibilityLabel={props.a11y ?? props.label} accessibilityState={{ selected: Boolean(props.active), disabled: Boolean(props.disabled) }} disabled={props.disabled} onPress={props.onPress} className={`min-w-[58px] items-center gap-1 rounded-2xl px-1.5 py-1.5 ${props.active ? 'bg-white/15' : ''} ${props.disabled ? 'opacity-50' : ''}`}>
      {props.children}
      <Text numberOfLines={1} className="text-[11px] font-bold text-white">{props.label}</Text>
    </Pressable>
  );
}

/**
 * «Crear sticker» (José, 20/10: «I upload a photo, the background goes away, I
 * add text and make the sticker, like WhatsApp»; design `s1-app-crear-sticker`).
 * Pick a photo, ML Kit removes the background on the phone, then text, emojis
 * and the pencil on top (move, pinch, rotate), white outline, and it is kept in
 * «Mis stickers» or sent to the chat. The photo comes picked by «Crear»
 * (José 26/11), through `StickerPhotoContext`.
 */
export function CreateSticker(props: { visible: boolean; chatName: string; onClose: () => void; onSave: (file: { uri: string; width: number; height: number }) => Promise<ApiOutcome<LibrarySticker>>; onSend: (sticker: LibrarySticker) => Promise<boolean> }) {
  const colors = useColores();
  const margins = useMargenes();
  const reducedMotion = useReducedMotion();
  const [tool, setTool] = useState<Tool>('none');
  const [penColor, setPenColor] = useState<string>(TEXT_COLORS[0]);
  const [brush, setBrush] = useState<{ mode: MaskMode; size: BrushSize }>({ mode: 'erase', size: 'M' });
  const [typing, setTyping] = useState<{ id: string | null; text: string } | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [state, dispatch] = useReducer(editSticker, undefined, initialEditorState);
  const { visible, onClose } = props;
  const picked = useContext(StickerPhotoContext);
  const cutout = useStickerCutout({ visible, picked, automatic: state.cutout, strokes: state.maskStrokes, outline: state.outline });
  const { phase, view } = cutout;

  /** The automatic-background switch: on and off; with no mask yet (the model was downloading), tries again. */
  const toggleAutomatic = () => (cutout.mask ? dispatch({ type: 'toggle-cutout' }) : void cutout.retryAutomatic());

  const brushStroke = (points: Point[]) => {
    const stroke = view ? maskStroke(brush.mode, BRUSH_SIZES[brush.size], points, view) : null;
    if (stroke) dispatch({ type: 'add-mask-stroke', stroke });
  };

  const finish = async (send: boolean) => {
    if (!cutout.shown || phase === 'saving') return;
    cutout.setPhase('saving');
    try {
      const built = await composeSticker({ image: cutout.shown.uri, outline: state.outline, layers: layersForComposition(state) });
      const saved = await props.onSave({ uri: built.uri, width: STICKER_SIZE, height: STICKER_SIZE });
      if (!saved.ok) throw new Error(saved.reason);
      if (send && !(await props.onSend(saved.data))) throw new Error('Se guardó en Mis stickers, pero no se pudo mandar.');
      onClose();
    } catch (error) {
      cutout.setNotice(error instanceof Error ? error.message : 'No se pudo armar el sticker.');
      cutout.setPhase('editing');
    }
  };

  const saveText = () => {
    if (!typing) return;
    if (typing.id) dispatch({ type: 'set-text', id: typing.id, text: typing.text });
    else dispatch({ type: 'add-text', text: typing.text });
    setTyping(null);
  };

  const selected = state.layers.find((layer) => layer.id === state.selection);
  const drawing = tool === 'pen';
  const cutting = tool === 'cut';
  const activeColor = drawing ? penColor : selected?.color;
  const pickColor = (color: string) => (drawing ? setPenColor(color) : dispatch({ type: 'set-color', color }));
  const ready = phase === 'editing';
  const hasCutout = state.cutout && Boolean(cutout.mask);
  const pen = drawing ? { color: penColor, width: PEN_WIDTH } : cutting ? { color: BRUSH_TRAIL[brush.mode], width: BRUSH_SIZES[brush.size] * 2 } : null;
  const backdrop = cutting && brush.mode === 'restore' && cutout.photo && view ? { uri: cutout.photo.uri, frame: photoFrame(cutout.photo, view) } : null;
  const side = Math.max(0, Math.min(area.width * CANVAS_SHARE, area.height - OUTLINE_GAP * 2));
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}>
        {/* One UI (José 15/12, prototype `editor()`): a black screen that comes up 40 px. */}
        <Animated.View entering={sheetEntering(reducedMotion)} testID="crear-sticker" className="flex-1 bg-black" style={{ paddingTop: margins.cabecera, paddingBottom: margins.pie }}>
          {/* The bar of the viewers: close, the title and its hint. */}
          <View className="flex-row items-center gap-1.5 px-2 pb-2.5 pt-1">
            <Pressable testID="btn-cerrar-sticker" accessibilityLabel="Cerrar" onPress={onClose} className="h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
              <X size={22} color="white" />
            </Pressable>
            <View className="min-w-0 flex-1">
              <Text className="text-[15px] font-bold text-white">Crear sticker</Text>
              <Text numberOfLines={1} className="text-[12px] text-white/75">Foto · arrastra para mover, pellizca para escalar</Text>
            </View>
          </View>

          <View className="flex-1 items-center justify-center" onLayout={(event) => setArea({ width: event.nativeEvent.layout.width - 32, height: event.nativeEvent.layout.height - 32 })}>
            {/* The canvas with its dashed outline 6 outside (prototype `.chk`). */}
            <View testID="contorno-lienzo-sticker" className="rounded-[28px] border-2 border-dashed border-white/25" style={{ padding: OUTLINE_GAP - 2 }}>
              {phase === 'cutting' || side === 0 ? (
                <View className="overflow-hidden rounded-[22px] bg-white/10" style={{ width: side || 200, height: side || 200 }} />
              ) : (
                <StickerCanvas
                  width={side}
                  height={side}
                  image={cutout.preview}
                  layers={state.layers}
                  selection={state.selection}
                  cutoutBadge={hasCutout && !cutting}
                  pen={pen}
                  backdrop={backdrop}
                  busy={cutout.busy}
                  onSelect={(id) => dispatch({ type: 'select', id })}
                  onEditText={(id) => setTyping({ id, text: state.layers.find((layer) => layer.id === id)?.text ?? '' })}
                  onTransform={(id, change) => dispatch({ type: 'transform', id, ...change })}
                  onStroke={(points) => (cutting ? brushStroke(points) : dispatch({ type: 'add-stroke', points, color: penColor, width: PEN_WIDTH }))}
                />
              )}
            </View>
            {phase === 'cutting' ? (
              <View testID="pastilla-quitando-fondo" className="absolute bottom-3.5 flex-row items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2">
                <ActivityIndicator size="small" color="white" />
                <Text className="text-[13px] font-bold text-white">Quitando el fondo…</Text>
              </View>
            ) : null}
            {cutout.notice ? <Text testID="aviso-sticker" className="absolute bottom-3.5 left-6 right-6 rounded-2xl bg-black/65 px-3 py-2 text-center text-[13px] text-white">{cutout.notice}</Text> : null}
          </View>

          {/* The tools: icon over label (prototype `.tools`). */}
          <View className="flex-row justify-around px-2 pb-1 pt-2">
            <ToolButton testID="btn-recortar" label="Recortar" a11y="Recortar: borrar o restaurar" active={cutting} disabled={!ready} onPress={() => { dispatch({ type: 'select', id: null }); setTool((before) => (before === 'cut' ? 'none' : 'cut')); }}>
              <Scissors size={22} color="white" />
            </ToolButton>
            <ToolButton testID="btn-texto-sticker" label="Agregar texto" disabled={!ready} onPress={() => { setTool('none'); setTyping({ id: null, text: '' }); }}>
              <Type size={22} color="white" />
            </ToolButton>
            <ToolButton testID="btn-emoji-sticker" label="Agregar emoji" active={tool === 'emoji'} disabled={!ready} onPress={() => setTool((before) => (before === 'emoji' ? 'none' : 'emoji'))}>
              <Smile size={22} color="white" />
            </ToolButton>
            <ToolButton testID="btn-lapiz-sticker" label="Dibujar" active={drawing} disabled={!ready} onPress={() => { dispatch({ type: 'select', id: null }); setTool((before) => (before === 'pen' ? 'none' : 'pen')); }}>
              <Pencil size={22} color="white" />
            </ToolButton>
            <ToolButton testID="btn-deshacer-sticker" label="Deshacer" disabled={!ready} onPress={() => dispatch({ type: 'undo' })}>
              <Undo2 size={22} color="white" />
            </ToolButton>
          </View>

          {tool === 'emoji' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 2, paddingHorizontal: 12 }} style={{ flexGrow: 0 }}>
              {EMOJIS.map((emoji) => (
                <Pressable key={emoji} testID={`emoji-sticker-${emoji}`} onPress={() => { dispatch({ type: 'add-emoji', emoji }); setTool('none'); }} className="h-12 w-12 items-center justify-center rounded-[12px] active:bg-white/10"><Text className="text-[28px]">{emoji}</Text></Pressable>
              ))}
            </ScrollView>
          ) : null}

          {/* The second row: pills (prototype `.tools.sub`). Cutting, the brush; otherwise the colors and the outline. */}
          {cutting ? (
            <CutoutTools mode={brush.mode} size={brush.size} automatic={state.cutout} automaticAvailable={Boolean(cutout.mask)} onMode={(mode) => setBrush((before) => ({ ...before, mode }))} onSize={(size) => setBrush((before) => ({ ...before, size }))} onAutomatic={toggleAutomatic} />
          ) : (
            <View className="flex-row items-center justify-between gap-2 px-4 pb-1 pt-1.5 opacity-90">
              <View className="flex-row items-center gap-0.5 rounded-full bg-white/10 px-1.5 py-1">
                {TEXT_COLORS.map((color) => (
                  <Pressable key={color} testID={`color-sticker-${color}`} accessibilityLabel={`Color ${color}`} onPress={() => pickColor(color)} hitSlop={4} className="h-8 w-8 items-center justify-center rounded-full" style={{ borderWidth: activeColor === color ? 2.5 : 0, borderColor: colors.primary }}>
                    <View className="h-5 w-5 rounded-full border border-white/35" style={{ backgroundColor: color }} />
                  </Pressable>
                ))}
              </View>
              {selected ? (
                <Pressable testID="btn-borrar-capa" accessibilityLabel="Borrar" onPress={() => dispatch({ type: 'remove', id: selected.id })} className="h-9 flex-row items-center gap-1.5 rounded-full bg-white/10 px-2.5">
                  <Trash2 size={18} color="white" />
                  <Text className="text-[12px] font-bold text-white">Borrar</Text>
                </Pressable>
              ) : (
                <Pressable testID="btn-borde-sticker" accessibilityRole="switch" accessibilityState={{ checked: state.outline }} onPress={() => dispatch({ type: 'toggle-outline' })} className={`h-9 flex-row items-center gap-1.5 rounded-full px-2.5 ${state.outline ? 'bg-primary' : 'bg-white/10'}`}>
                  <CircleDashed size={16} color="white" />
                  <Text className="text-[12px] font-bold text-white">Borde {state.outline ? 'ON' : 'OFF'}</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Where it goes, «Guardar en Mis stickers» in white and the round send (prototype `.edf`). */}
          <View className="px-4 pb-3 pt-3">
            <Text numberOfLines={1} className="text-[12px] text-white/75">Para: {props.chatName} · Sticker personal</Text>
            <View className="mt-2.5 flex-row items-center gap-2">
              <Pressable testID="btn-guardar-sticker" disabled={!ready || !cutout.shown} onPress={() => void finish(false)} className={`h-12 flex-1 items-center justify-center rounded-full bg-white active:opacity-80 ${!ready || !cutout.shown ? 'opacity-50' : ''}`}>
                <Text className="text-[14px] font-bold text-black">Guardar en Mis stickers</Text>
              </Pressable>
              <Pressable testID="btn-mandar-sticker" accessibilityLabel="Enviar el sticker" disabled={!ready || !cutout.shown} onPress={() => void finish(true)} className={`h-12 w-12 items-center justify-center rounded-full bg-primary active:opacity-80 ${!ready || !cutout.shown ? 'opacity-50' : ''}`}>
                {phase === 'saving' ? <ActivityIndicator color={colors['on-primary']} /> : <Send size={20} color={colors['on-primary']} />}
              </Pressable>
            </View>
          </View>

          {typing ? (
            <View className="absolute inset-0 justify-center bg-black/75 px-6">
              <TextInput testID="input-texto-sticker" autoFocus value={typing.text} onChangeText={(text) => setTyping({ ...typing, text })} placeholder="Escribe algo" placeholderTextColor="rgba(255,255,255,0.5)" maxLength={40} className="text-center text-[32px] font-bold text-white" onSubmitEditing={saveText} />
              <Pressable testID="btn-listo-texto" onPress={saveText} className="mt-6 h-12 items-center justify-center self-center rounded-full bg-primary px-8">
                <Text className="font-semibold text-on-primary">Listo</Text>
              </Pressable>
            </View>
          ) : null}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

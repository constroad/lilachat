import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, ToastAndroid, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Check, Plus, Send, TriangleAlert } from 'lucide-react-native';
import { WHATSAPP_CAPTION_MAX, whatsappCountsLine, type WhatsappChoice, type WhatsappSendRequest } from '@lilachat/shared';
import { Sheet } from '../../../ui/Sheet';
import { SheetTitle } from '../../../ui/SheetMenu';
import { useColores } from '../../../ui/tema';
import type { ChatMessage } from '../../../chat/useChat';
import { GroupChip, MediaThumb, WaIcon } from './WhatsappParts';
import { reportWhatsappFailure } from './reportWhatsappFailure';
import { askItems, botFileSendRequest, botFileThumb, choiceOf, pickedCounts, sendAfterUndo, sendLabel, sheetSendRequest, tileLabel, type BotFilePick, type ClientWhatsappView, type WhatsappTarget } from './clientWhatsappStore';

/**
 * «Enviar al grupo de WhatsApp» by hand (José 23/12: a modal from the message, the admin sends it himself): only an
 * admin's long-press on a photo opens it, never the server. The chosen photos and videos as
 * thumbnails (a tap leaves one out), an optional message, the group, «Cancelar» (closes, nothing is posted) and
 * «Enviar N», which gives 5 s to «Deshacer» before anything leaves.
 */
const toast = (text: string) => ToastAndroid.show(text, ToastAndroid.SHORT);
const THUMB_MS = 200;
const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
const THUMB = 64;

/** What the sheet is doing: choosing, inside the undo window, or waiting for the server. */
type Phase = 'pick' | 'undo' | 'posting';

type Props = {
  view: ClientWhatsappView | null;
  target: WhatsappTarget | null;
  messages: readonly ChatMessage[];
  /** The photos it opened with; null keeps it closed. */
  seqs: readonly number[] | null;
  /** The message it opens with: a retry's, of the line that failed (José 26/12). */
  message?: string;
  /** One bot photo or video instead, with its message to edit (José 25/12). */
  botFile?: BotFilePick | null;
  onClose: () => void;
  /** They went: the hook closes it and reads the view again. */
  onSent: () => void;
};

export function WhatsappSendSheet(props: Props) {
  const { view, target, seqs, botFile } = props;
  const open = Boolean(view && target && (seqs?.length || botFile));
  return (
    <Sheet visible={open} onClose={props.onClose} dragArea="handle" keyboard="avoid" maxHeight="90%" testID="hoja-whatsapp" className="px-3">
      {/* Closing it inside the undo window unmounts the body, and its cleanup sends right away (José 25/12). */}
      {open && view && target && botFile ? <BotFileBody key={`${botFile.seq}-${botFile.place}`} view={view} target={target} pick={botFile} onClose={props.onClose} onSent={props.onSent} /> : null}
      {open && view && target && seqs && !botFile ? <SendBody key={`${seqs.join(',')}|${props.message ?? ''}`} {...props} view={view} target={target} seqs={seqs} /> : null}
    </Sheet>
  );
}

type BodyProps = Props & { view: ClientWhatsappView; target: WhatsappTarget; seqs: readonly number[] };

/**
 * «Enviar N» with its undo window and the server's answer. Only «Deshacer» calls it off (back to choosing, nothing
 * posted); closing the sheet in those 5 s sends right away (José 25/12: «Enviando…» looked done, and closing it lost
 * the send without a word). A refusal shows in the sheet, or as a toast once it closed, and goes to LilaStore.
 */
function useSendWithUndo(target: WhatsappTarget, onSent: () => void) {
  const [phase, setPhase] = useState<Phase>('pick');
  const [error, setError] = useState<string | null>(null);
  const undo = useRef<{ cancel: () => boolean; flush: () => boolean } | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      undo.current?.flush();
    };
  }, []);
  const send = (body: WhatsappSendRequest | null, choice: WhatsappChoice) => {
    if (!body) return;
    setError(null);
    setPhase('undo');
    undo.current = sendAfterUndo(target, body, {
      onPosting: () => setPhase('posting'),
      onReport: reportWhatsappFailure,
      onResult: (failed) => {
        if (!failed) {
          toast(`Enviado a «${choice.group.name}»`);
          return onSent();
        }
        if (!mounted.current) return toast(failed);
        setPhase('pick');
        setError(failed);
      },
    });
  };
  const cancelSend = () => {
    if (!undo.current?.cancel()) return;
    setPhase('pick');
    toast('No se envió nada');
  };
  return { phase, error, send, cancelSend };
}

function usePicked(seqs: readonly number[], busy: boolean) {
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set(seqs));
  const toggle = (seq: number) => {
    if (busy) return;
    setPicked((now) => {
      const next = new Set(now);
      if (next.has(seq)) next.delete(seq);
      else next.add(seq);
      return next;
    });
  };
  return { picked, toggle };
}

function SendBody(props: BodyProps) {
  const { view, seqs } = props;
  const [key, setKey] = useState<string | null>(null);
  const [message, setMessage] = useState(props.message ?? '');
  const sending = useSendWithUndo(props.target, props.onSent);
  const busy = sending.phase === 'posting';
  const { picked, toggle } = usePicked(seqs, busy);
  const choice = choiceOf(view, key);
  if (!choice) return null;
  const chosen = seqs.filter((seq) => picked.has(seq));
  if (sending.phase === 'undo') return <UndoRow count={chosen.length} group={choice.group.name} onUndo={sending.cancelSend} />;
  return (
    <View accessibilityLiveRegion="polite" className="gap-3 px-1">
      <SheetTitle onClose={props.onClose} closeTestID="hoja-whatsapp-cerrar">Enviar al grupo de WhatsApp</SheetTitle>
      <View className="flex-row items-center gap-3 px-1">
        <WaIcon size={34} />
        <Text className="min-w-0 flex-1 text-[13px] font-semibold text-on-surface-variant">{chosen.length ? `${whatsappCountsLine(pickedCounts(chosen, props.messages))} · toca una miniatura para dejarla fuera` : 'Elige al menos una'}</Text>
      </View>
      <PickRow items={askItems(seqs, props.messages)} picked={picked} busy={busy} onToggle={toggle} />
      <CaptionBox value={message} onChange={setMessage} startOpen={Boolean(props.message)} />
      {sending.error ? <ProblemLine text={sending.error} /> : null}
      <GroupChip choices={view.choices} choice={choice} onChange={setKey} testID="hoja-whatsapp-grupo" />
      <SheetButtons busy={busy} count={chosen.length} problem={sending.error} onCancel={props.onClose} onSend={() => sending.send(sheetSendRequest(seqs, picked, choice, message), choice)} />
    </View>
  );
}

/**
 * One bot photo or video (José 25/12: «con mensaje para editar por foto»): its thumbnail, the message already open
 * with the observation and its place, the group, «Cancelar» and «Enviar 1» with the same 5 s to undo.
 */
function BotFileBody(props: { view: ClientWhatsappView; target: WhatsappTarget; pick: BotFilePick; onClose: () => void; onSent: () => void }) {
  const { view, pick } = props;
  const [key, setKey] = useState<string | null>(null);
  const [message, setMessage] = useState(pick.caption);
  const sending = useSendWithUndo(props.target, props.onSent);
  const choice = choiceOf(view, key);
  if (!choice) return null;
  if (sending.phase === 'undo') return <UndoRow count={1} group={choice.group.name} onUndo={sending.cancelSend} />;
  const thumb = botFileThumb(pick);
  return (
    <View accessibilityLiveRegion="polite" className="gap-3 px-1">
      <SheetTitle onClose={props.onClose} closeTestID="hoja-whatsapp-cerrar">Enviar al grupo de WhatsApp</SheetTitle>
      <View className="flex-row items-center gap-3 px-1">
        <View testID={`hoja-whatsapp-archivo-${pick.seq}-${pick.place}`} accessibilityLabel={tileLabel(thumb)}>
          <MediaThumb message={thumb} side={THUMB} radius={14} />
        </View>
        <Text className="min-w-0 flex-1 text-[13px] font-semibold text-on-surface-variant">{`${thumb.kind === 'video' ? 'Este video' : 'Esta foto'} · edita el mensaje que va con ella`}</Text>
      </View>
      <CaptionBox value={message} onChange={setMessage} startOpen />
      {sending.error ? <ProblemLine text={sending.error} /> : null}
      <GroupChip choices={view.choices} choice={choice} onChange={setKey} testID="hoja-whatsapp-grupo" />
      <SheetButtons busy={sending.phase === 'posting'} count={1} problem={sending.error} onCancel={props.onClose} onSend={() => sending.send(botFileSendRequest(pick, choice, message), choice)} />
    </View>
  );
}

/** Inside the undo window: «Enviando N a «grupo»» and «Deshacer». */
function UndoRow(props: { count: number; group: string; onUndo: () => void }) {
  const colors = useColores();
  return (
    <View testID="hoja-whatsapp-enviando" accessibilityLiveRegion="polite" className="min-h-[64px] flex-row items-center gap-2.5 px-2 py-2">
      <View className="h-[34px] w-[34px] items-center justify-center rounded-full bg-en-linea">
        <Check size={18} strokeWidth={3} color={colors.surface} />
      </View>
      <Text numberOfLines={2} className="min-w-0 flex-1 text-[15px] font-bold text-on-surface">{`Enviando ${props.count} a «${props.group}»`}</Text>
      <Pressable testID="hoja-whatsapp-deshacer" onPress={props.onUndo} accessibilityRole="button" hitSlop={8} className="h-11 justify-center rounded-xl px-3">
        <Text className="text-[14px] font-extrabold text-primary">Deshacer</Text>
      </Pressable>
    </View>
  );
}

function PickRow(props: { items: readonly ChatMessage[]; picked: ReadonlySet<number>; busy: boolean; onToggle: (seq: number) => void }) {
  if (!props.items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-grow-0" contentContainerStyle={{ gap: 8, padding: 2 }} keyboardShouldPersistTaps="handled">
      {props.items.map((one) => <PickThumb key={one.seq} message={one} on={props.picked.has(one.seq)} busy={props.busy} onPress={() => props.onToggle(one.seq)} />)}
    </ScrollView>
  );
}

/** «+ Agregar un mensaje (opcional)», which opens the box with its counter. */
function CaptionBox(props: { value: string; onChange: (text: string) => void; /** Already written for the admin to edit: open, without the keyboard. */ startOpen?: boolean }) {
  const colors = useColores();
  const [open, setOpen] = useState(Boolean(props.startOpen));
  if (!open) {
    return (
      <Pressable testID="hoja-whatsapp-agregar-mensaje" onPress={() => setOpen(true)} accessibilityRole="button" className="h-9 flex-row items-center gap-1.5 self-start rounded-full px-1">
        <Plus size={16} color={colors.primary} />
        <Text className="text-[13.5px] font-bold text-primary">Agregar un mensaje (opcional)</Text>
      </Pressable>
    );
  }
  return (
    <View>
      <TextInput
        testID="hoja-whatsapp-mensaje"
        accessibilityLabel="Mensaje para el grupo"
        value={props.value}
        onChangeText={props.onChange}
        maxLength={WHATSAPP_CAPTION_MAX}
        multiline
        autoFocus={!props.startOpen}
        placeholder="Mensaje para el grupo, va con lo que envías"
        placeholderTextColor={colors['on-surface-variant']}
        className="max-h-28 min-h-[44px] rounded-2xl bg-surface-variant px-3 py-2.5 text-[14.5px] text-on-surface"
      />
      <Text className="mt-0.5 text-right text-[11.5px] text-on-surface-variant">{`${props.value.length}/${WHATSAPP_CAPTION_MAX}`}</Text>
    </View>
  );
}

function ProblemLine(props: { text: string }) {
  const colors = useColores();
  return (
    <View testID="hoja-whatsapp-error" className="flex-row items-center gap-1.5 px-1">
      <TriangleAlert size={14} color={colors.error} />
      <Text className="min-w-0 flex-1 text-[13px] text-error">{props.text}</Text>
    </View>
  );
}

/** «Cancelar» (closes, nothing is posted) and «Enviar N» (WhatsApp green); «Enviando…» while posting, «Reintentar» after a failure. */
function SheetButtons(props: { busy: boolean; count: number; problem: string | null; onCancel: () => void; onSend: () => void }) {
  const colors = useColores();
  const off = props.busy || !props.count;
  return (
    <View className="flex-row items-center justify-end gap-2 pt-1">
      <Pressable testID="hoja-whatsapp-cancelar" disabled={props.busy} onPress={props.onCancel} accessibilityRole="button" className={`h-11 justify-center rounded-full px-4 ${props.busy ? 'opacity-50' : ''}`}>
        <Text className="text-[14px] font-bold text-on-surface-variant">Cancelar</Text>
      </Pressable>
      <Pressable testID="hoja-whatsapp-enviar" disabled={off} onPress={props.onSend} accessibilityRole="button" className={`h-11 flex-row items-center gap-1.5 rounded-full bg-en-linea px-5 ${off ? 'opacity-50' : ''}`}>
        {props.busy ? <ActivityIndicator size="small" color={colors.surface} /> : <Send size={16} color={colors.surface} />}
        <Text className="text-[14px] font-extrabold text-surface">{props.busy ? 'Enviando…' : sendLabel(props.count, props.problem)}</Text>
      </Pressable>
    </View>
  );
}

/** A thumbnail of the set: picked with its green check; left out, dimmed and a little smaller. */
function PickThumb(props: { message: ChatMessage; on: boolean; busy: boolean; onPress: () => void }) {
  const colors = useColores();
  const reduced = useReducedMotion();
  const level = useSharedValue(props.on ? 1 : 0);
  useEffect(() => {
    level.value = reduced ? (props.on ? 1 : 0) : withTiming(props.on ? 1 : 0, { duration: THUMB_MS, easing: ease });
  }, [props.on, reduced, level]);
  const style = useAnimatedStyle(() => ({ opacity: 0.42 + 0.58 * level.value, transform: [{ scale: 0.92 + 0.08 * level.value }] }));
  return (
    <Pressable testID={`hoja-whatsapp-miniatura-${props.message.seq}`} onPress={props.onPress} disabled={props.busy} accessibilityRole="checkbox" accessibilityState={{ checked: props.on }} accessibilityLabel={tileLabel(props.message)}>
      <Animated.View style={style}>
        <MediaThumb message={props.message} side={THUMB} radius={14} />
        <View className={`absolute right-1 top-1 h-5 w-5 items-center justify-center rounded-full border-2 border-surface ${props.on ? 'bg-en-linea' : 'bg-black/40'}`}>
          {props.on ? <Check size={11} strokeWidth={3.4} color={colors.surface} /> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

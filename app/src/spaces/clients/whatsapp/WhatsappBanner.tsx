import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, ToastAndroid, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type EntryExitAnimationFunction } from 'react-native-reanimated';
import { Check, Plus, Send, TriangleAlert, X } from 'lucide-react-native';
import { whatsappOfferQuestion, whatsappPendingLine, WHATSAPP_CAPTION_MAX, type WhatsappChoice, type WhatsappPending } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import type { ChatMessage } from '../../../chat/useChat';
import { COLUMN, GroupChip, MediaThumb, WaIcon } from './WhatsappParts';
import { answerAll, askItems, bannerSendRequests, choiceOf, laterRequest, pickedCounts, sendLabel, startUndoWindow, type ClientWhatsappView, type WhatsappTarget } from './clientWhatsappStore';

/**
 * Over the composer of a client's channel (José 23/12, approved prototype `.banner` and `.pill`): the banner asks an
 * admin whether the channel's photos and videos go to the client's WhatsApp group too — a tap on a thumbnail leaves it
 * out, an optional message goes with them, «Ahora no» leaves them waiting a week, and «Enviar N» gives 5 s to
 * «Deshacer» before anything leaves. The pill keeps what «Ahora no» left at hand.
 */
const toast = (text: string) => ToastAndroid.show(text, ToastAndroid.SHORT);
/** Prototype `rise`: up from the composer, 22 dp and .97 → 1, ~400 ms on cubic-bezier(.2,.8,.2,1); it leaves the same way. */
const RISE_MS = 400;
const LEAVE_MS = 240;
const THUMB_MS = 200;
const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
const easeIn = Easing.bezier(0.4, 0, 1, 1);
const THUMB = 58;

const riseIn: EntryExitAnimationFunction = () => {
  'worklet';
  const timing = { duration: RISE_MS, easing: ease };
  return { initialValues: { opacity: 0, transform: [{ translateY: 22 }, { scale: 0.97 }] }, animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }, { scale: withTiming(1, timing) }] } };
};
const sinkOut: EntryExitAnimationFunction = () => {
  'worklet';
  const timing = { duration: LEAVE_MS, easing: easeIn };
  return { initialValues: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] }, animations: { opacity: withTiming(0, timing), transform: [{ translateY: withTiming(22, timing) }, { scale: withTiming(0.97, timing) }] } };
};
const pillIn: EntryExitAnimationFunction = () => {
  'worklet';
  const timing = { duration: RISE_MS, easing: ease };
  return { initialValues: { opacity: 0, transform: [{ translateY: 10 }, { scale: 0.8 }] }, animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }, { scale: withTiming(1, timing) }] } };
};

/** What the banner is doing: asking, inside the undo window, or waiting for the server. */
type Phase = 'ask' | 'undo' | 'posting';

type BannerProps = {
  view: ClientWhatsappView;
  target: WhatsappTarget;
  messages: readonly ChatMessage[];
  /** The photos it asks about. */
  seqs: readonly number[];
  /** Whether they are the server's offer (its `sending` and `failed` are about them). */
  isOffer: boolean;
  /** It was answered: the hook hides it and reads the view again. */
  onAnswered: () => void;
};

/** The banner in its rising frame; null hides it, and it sinks away. */
export function WhatsappBannerFrame({ banner }: { banner: BannerProps | null }) {
  const reduced = useReducedMotion();
  return (
    <View className="px-3">
      {banner ? (
        <Animated.View key={banner.seqs.join(',')} entering={reduced ? undefined : riseIn} exiting={reduced ? undefined : sinkOut} style={[COLUMN, { transformOrigin: 'bottom' }]}>
          <WhatsappOfferBanner {...banner} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The banner's answers: «Ahora no», «Enviar N» with its undo window, and «Deshacer». */
function useBannerAnswers(props: BannerProps, picked: ReadonlySet<number>) {
  const [phase, setPhase] = useState<Phase>('ask');
  const [error, setError] = useState<string | null>(null);
  const undo = useRef<{ cancel: () => boolean } | null>(null);
  // Leaving the chat inside the window sends nothing: the photos stay offered.
  useEffect(() => () => void undo.current?.cancel(), []);
  const { target, seqs, onAnswered } = props;
  const finish = async (bodies: Parameters<typeof answerAll>[1], done: string) => {
    setPhase('posting');
    setError(null);
    const failed = await answerAll(target, bodies);
    if (failed) {
      setPhase('ask');
      setError(failed);
      return;
    }
    toast(done);
    onAnswered();
  };
  const later = () => void finish([laterRequest(seqs)], 'Quedan pendientes: decide cuando quieras');
  const send = (choice: WhatsappChoice, message: string) => {
    const requests = bannerSendRequests(seqs, picked, choice, message);
    if (!requests.length) return;
    setError(null);
    setPhase('undo');
    undo.current = startUndoWindow(() => void finish(requests, `Enviadas a «${choice.group.name}»`));
  };
  const cancelSend = () => {
    if (undo.current?.cancel()) void finish([laterRequest(seqs)], 'No se envió nada: quedan pendientes');
  };
  return { phase, error, later, send, cancelSend };
}

function WhatsappOfferBanner(props: BannerProps) {
  const { view, seqs } = props;
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set(seqs));
  const [key, setKey] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const answers = useBannerAnswers(props, picked);
  const choice = choiceOf(view, key);
  if (!choice) return null;
  const chosen = seqs.filter((seq) => picked.has(seq));
  if (answers.phase === 'undo') return <UndoRow count={chosen.length} group={choice.group.name} onUndo={answers.cancelSend} />;
  const serverSending = props.isOffer && Boolean(view.offer?.sending);
  const problem = answers.error ?? (props.isOffer ? view.offer?.failed : undefined);
  const busy = answers.phase === 'posting' || serverSending;
  const toggle = (seq: number) => {
    if (busy) return;
    setPicked((now) => {
      const next = new Set(now);
      if (next.has(seq)) next.delete(seq);
      else next.add(seq);
      return next;
    });
  };
  return (
    <View testID="banner-whatsapp" accessibilityLiveRegion="polite" className="mb-2 gap-2.5 rounded-[24px] border border-en-linea/35 bg-surface py-3 pl-3.5 pr-3" style={{ elevation: 4 }}>
      <View className="flex-row items-start gap-3">
        <WaIcon />
        <View className="min-w-0 flex-1">
          <Text className="text-[14.5px] font-bold leading-snug text-on-surface">{chosen.length ? whatsappOfferQuestion(pickedCounts(chosen, props.messages), choice.group.name) : 'Elige al menos una'}</Text>
          <Text className="mt-0.5 text-[12.5px] font-semibold text-on-surface-variant">Toca una miniatura para dejarla fuera</Text>
        </View>
      </View>
      <PickRow items={askItems(seqs, props.messages)} picked={picked} busy={serverSending} onToggle={toggle} />
      <CaptionBox value={message} onChange={setMessage} />
      {problem ? <ProblemLine text={problem} /> : null}
      <GroupChip choices={view.choices} choice={choice} onChange={setKey} testID="banner-whatsapp-grupo" />
      <BannerButtons busy={busy} count={chosen.length} problem={problem} onLater={answers.later} onSend={() => answers.send(choice, message)} />
    </View>
  );
}

/** Inside the undo window: «Enviando N a «grupo»» and «Deshacer». */
function UndoRow(props: { count: number; group: string; onUndo: () => void }) {
  const colors = useColores();
  return (
    <View testID="banner-whatsapp" accessibilityLiveRegion="polite" className="mb-2 flex-row items-center gap-2.5 rounded-[24px] border border-en-linea/35 bg-surface py-2.5 pl-3.5 pr-2" style={{ elevation: 4 }}>
      <View className="h-[30px] w-[30px] items-center justify-center rounded-full bg-en-linea">
        <Check size={16} strokeWidth={3} color={colors.surface} />
      </View>
      <Text numberOfLines={2} className="min-w-0 flex-1 text-[14.5px] font-bold text-on-surface">{`Enviando ${props.count} a «${props.group}»`}</Text>
      <Pressable testID="banner-whatsapp-deshacer" onPress={props.onUndo} accessibilityRole="button" hitSlop={8} className="h-10 justify-center rounded-xl px-2.5">
        <Text className="text-[13px] font-extrabold text-primary">Deshacer</Text>
      </Pressable>
    </View>
  );
}

function PickRow(props: { items: readonly ChatMessage[]; picked: ReadonlySet<number>; busy: boolean; onToggle: (seq: number) => void }) {
  if (!props.items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-grow-0" contentContainerStyle={{ gap: 6, padding: 2 }} keyboardShouldPersistTaps="handled">
      {props.items.map((one) => <PickThumb key={one.seq} message={one} on={props.picked.has(one.seq)} busy={props.busy} onPress={() => props.onToggle(one.seq)} />)}
    </ScrollView>
  );
}

/** «+ Agregar un mensaje (opcional)», which opens the box with its counter. */
function CaptionBox(props: { value: string; onChange: (text: string) => void }) {
  const colors = useColores();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Pressable testID="banner-whatsapp-agregar-mensaje" onPress={() => setOpen(true)} accessibilityRole="button" className="h-[30px] flex-row items-center gap-1.5 self-start rounded-full px-1">
        <Plus size={16} color={colors.primary} />
        <Text className="text-[13px] font-bold text-primary">Agregar un mensaje (opcional)</Text>
      </Pressable>
    );
  }
  return (
    <View>
      <TextInput
        testID="banner-whatsapp-mensaje"
        accessibilityLabel="Mensaje para el grupo"
        value={props.value}
        onChangeText={props.onChange}
        maxLength={WHATSAPP_CAPTION_MAX}
        multiline
        autoFocus
        placeholder="Mensaje para el grupo, va con las fotos"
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
    <View testID="banner-whatsapp-error" className="flex-row items-center gap-1.5">
      <TriangleAlert size={14} color={colors.error} />
      <Text className="min-w-0 flex-1 text-[13px] text-error">{props.text}</Text>
    </View>
  );
}

/** «Ahora no» and «Enviar N» (WhatsApp green); «Enviando…» while the server sends, «Reintentar» after a failure. */
function BannerButtons(props: { busy: boolean; count: number; problem: string | null | undefined; onLater: () => void; onSend: () => void }) {
  const colors = useColores();
  const off = props.busy || !props.count;
  return (
    <View className="flex-row items-center justify-end gap-2">
      <Pressable testID="banner-whatsapp-no" disabled={props.busy} onPress={props.onLater} accessibilityRole="button" className={`h-9 justify-center rounded-full px-3 ${props.busy ? 'opacity-50' : ''}`}>
        <Text className="text-[13.5px] font-bold text-on-surface-variant">Ahora no</Text>
      </Pressable>
      <Pressable testID="banner-whatsapp-si" disabled={off} onPress={props.onSend} accessibilityRole="button" className={`h-9 flex-row items-center gap-1.5 rounded-full bg-en-linea px-4 ${off ? 'opacity-50' : ''}`}>
        {props.busy ? <ActivityIndicator size="small" color={colors.surface} /> : <Send size={16} color={colors.surface} />}
        <Text className="text-[13.5px] font-extrabold text-surface">{props.busy ? 'Enviando…' : sendLabel(props.count, props.problem)}</Text>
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
    <Pressable testID={`banner-whatsapp-miniatura-${props.message.seq}`} onPress={props.onPress} disabled={props.busy} accessibilityRole="checkbox" accessibilityState={{ checked: props.on }} accessibilityLabel={props.message.kind === 'video' ? 'Video' : 'Foto'}>
      <Animated.View style={style}>
        <MediaThumb message={props.message} side={THUMB} radius={14} />
        <View className={`absolute right-1 top-1 h-5 w-5 items-center justify-center rounded-full border-2 border-surface ${props.on ? 'bg-en-linea' : 'bg-black/40'}`}>
          {props.on ? <Check size={11} strokeWidth={3.4} color={colors.surface} /> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

/** What «Ahora no» left, centered over the composer (prototype `.pill`): three mini thumbs, «N sin enviar al grupo», «Enviar» and ×. */
export function WhatsappPendingPill(props: { pending: WhatsappPending; messages: readonly ChatMessage[]; onOpen: () => void; onHide: () => void }) {
  const colors = useColores();
  const reduced = useReducedMotion();
  const minis = askItems(props.pending.seqs, props.messages).slice(0, 3);
  return (
    <View className="items-center px-3 pb-1.5">
      <Animated.View entering={reduced ? undefined : pillIn} testID="pildora-whatsapp" className="h-[38px] max-w-full flex-row items-center gap-2 rounded-full bg-surface pl-3 pr-1.5" style={{ elevation: 3 }}>
        {minis.length ? (
          <View className="flex-row">
            {minis.map((one, index) => (
              <View key={one.seq} className="rounded-[9px] border-2 border-surface" style={{ marginLeft: index ? -8 : 0 }}>
                <MediaThumb message={one} side={22} radius={7} />
              </View>
            ))}
          </View>
        ) : null}
        <Text numberOfLines={1} className="min-w-0 shrink text-[13px] font-bold text-on-surface">{whatsappPendingLine(props.pending.seqs.length)}</Text>
        <Pressable testID="pildora-whatsapp-enviar" onPress={props.onOpen} accessibilityRole="button" className="h-7 justify-center rounded-full bg-en-linea/15 px-3">
          <Text className="text-[13px] font-extrabold text-en-linea">Enviar</Text>
        </Pressable>
        <Pressable testID="pildora-whatsapp-ocultar" onPress={props.onHide} accessibilityRole="button" accessibilityLabel="Ocultar" hitSlop={6} className="h-7 w-7 items-center justify-center rounded-full">
          <X size={15} color={colors['on-surface-variant']} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Check, Clock, Send, TriangleAlert } from 'lucide-react-native';
import { WHATSAPP_ADMIN_ONLY, WHATSAPP_TEXT_MAX, whatsappHeaderLine, whatsappPeopleLine, whatsappRetrySeqs, whatsappTimeline, type WhatsappPending } from '@lilachat/shared';
import { GroupMessage } from './WhatsappGroup';
import { useColores } from '../../../ui/tema';
import { TAB_BODY } from '../ClientTabParts';
import type { ChatMessage } from '../../../chat/useChat';
import { COLUMN, GroupChip, MediaThumb, WaIcon } from './WhatsappParts';
import { choiceOf, entryMeta, filesLine, groupOf, writeToWhatsapp, type ClientWhatsappView, type WhatsappLogEntry, type WhatsappTarget } from './clientWhatsappStore';

/**
 * The «WhatsApp» tab of a client's channel (José 23/12, approved prototype `.wlist` and `.wcomp`), only for the
 * space's admins: the group, what «Ahora no» left waiting, what went (photos as a grid with their optional message,
 * and texts), and a box to write to the group as the company that rises with the keyboard.
 */
const LOG_THUMB = 46;

function GroupHeader(props: { name: string; reads: boolean; people: string }) {
  return (
    <View className="flex-row items-center gap-2.5 rounded-[20px] bg-surface px-3 py-2.5">
      <WaIcon size={40} />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[14.5px] font-bold text-on-surface">{props.name}</Text>
        <Text className="text-[12.5px] text-on-surface-variant">{whatsappHeaderLine(props.reads)}</Text>
        {props.people ? <Text testID="whatsapp-personas" numberOfLines={1} className="text-[12.5px] text-on-surface-variant">{props.people}</Text> : null}
      </View>
    </View>
  );
}

/** What «Ahora no» left (prototype `.pend`): its «Enviar» goes back to the chat with the send sheet open. */
function PendingCard(props: { pending: WhatsappPending; messages: readonly ChatMessage[]; onSend: (seqs: number[]) => void }) {
  const colors = useColores();
  const bySeq = new Map(props.messages.map((one) => [one.seq, one]));
  return (
    <Animated.View entering={FadeIn.duration(300)} testID="whatsapp-pendientes" className="gap-2.5 rounded-[20px] border border-dashed border-en-linea/45 bg-surface px-3 py-3">
      <View className="flex-row items-center gap-2">
        <Clock size={18} color={colors['on-surface-variant']} />
        <Text className="min-w-0 flex-1 text-[14px] font-bold text-on-surface">{`${props.pending.seqs.length} del chat sin enviar`}</Text>
        <Pressable testID="whatsapp-pendientes-enviar" onPress={() => props.onSend(props.pending.seqs)} accessibilityRole="button" className="h-9 flex-row items-center gap-1.5 rounded-full bg-en-linea px-4">
          <Send size={15} color={colors.surface} />
          <Text className="text-[13.5px] font-extrabold text-surface">Enviar</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-grow-0" contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
        {props.pending.seqs.map((seq) => <MediaThumb key={seq} message={bySeq.get(seq)} side={50} radius={12} />)}
      </ScrollView>
      <Text className="text-[12.5px] text-on-surface-variant">Se quedan aquí 7 días. También: mantén presionada la foto en el chat.</Text>
    </Animated.View>
  );
}

/** A clock turning while the entry goes (still with reduced motion). */
function SendingClock() {
  const colors = useColores();
  const reduced = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reduced) return undefined;
    turn.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1);
    return () => cancelAnimation(turn);
  }, [reduced, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return (
    <Animated.View style={style}>
      <Clock size={14} color={colors['on-surface-variant']} />
    </Animated.View>
  );
}

function StatusMark(props: { status: WhatsappLogEntry['status'] }) {
  const colors = useColores();
  if (props.status === 'sending') return <SendingClock />;
  if (props.status === 'failed') return <TriangleAlert size={14} color={colors.error} />;
  return <Check size={15} strokeWidth={2.6} color={colors['en-linea']} />;
}

const STATUS_LABEL: Record<WhatsappLogEntry['status'], string> = { sending: 'Enviando…', sent: 'Enviado', failed: 'No se pudo enviar' };

/** One's own bubble tinted WhatsApp green: the photos as a grid of four per row and their message, or the text. */
function LogEntry(props: { entry: WhatsappLogEntry; bySeq: ReadonlyMap<number, ChatMessage>; onRetry?: () => void }) {
  const { entry } = props;
  const colors = useColores();
  return (
    <Animated.View entering={FadeIn.duration(300)} testID={`whatsapp-entrada-${entry.id}`} accessibilityLabel={entry.kind === 'files' ? filesLine(entry) : undefined} className="max-w-[84%] gap-1.5 self-end rounded-[20px] rounded-br-md bg-en-linea/15 px-3 pb-1.5 pt-2">
      {entry.kind === 'files' ? (
        <View className="flex-row flex-wrap" style={{ gap: 3, maxWidth: LOG_THUMB * 4 + 9 }}>
          {entry.files.map((one) => <MediaThumb key={one.seq} message={props.bySeq.get(one.seq) ?? { seq: one.seq, kind: one.kind }} side={LOG_THUMB} radius={8} />)}
        </View>
      ) : null}
      {entry.text ? <Text selectable className="text-[15px] text-on-surface">{entry.text}</Text> : null}
      <View className="flex-row items-center justify-end gap-1.5" accessibilityLabel={STATUS_LABEL[entry.status]}>
        <Text className="text-[11.5px] text-on-surface-variant">{entryMeta(entry)}</Text>
        <StatusMark status={entry.status} />
      </View>
      {entry.status === 'failed' && entry.message ? <Text className="text-[12px] text-error">{entry.message}</Text> : null}
      {props.onRetry ? (
        <Pressable testID={`whatsapp-reintentar-${entry.id}`} onPress={props.onRetry} accessibilityRole="button" className="h-9 flex-row items-center gap-1.5 self-end rounded-full bg-en-linea px-4">
          <Send size={15} color={colors.surface} />
          <Text className="text-[13.5px] font-extrabold text-surface">Enviar de nuevo</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

function WriteBox(props: { view: ClientWhatsappView; target: WhatsappTarget; onSent: () => void }) {
  const colors = useColores();
  const [key, setKey] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choice = choiceOf(props.view, key);
  if (!choice) return null;
  const empty = !text.trim();
  const send = async () => {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError(null);
    const failed = await writeToWhatsapp(props.target, { text: clean, ...groupOf(choice) });
    setBusy(false);
    if (failed) return setError(failed);
    setText('');
    props.onSent();
  };
  return (
    <View className="border-t border-outline/15 bg-background px-2.5 pb-3 pt-2">
      <View className="gap-1.5" style={COLUMN}>
        <View className="flex-row items-center gap-1.5 px-1.5">
          <Text numberOfLines={1} className="shrink-0 text-[12.5px] text-on-surface-variant">Escribes como la empresa en</Text>
          <View className="min-w-0 shrink">
            <GroupChip choices={props.view.choices} choice={choice} onChange={setKey} testID="whatsapp-grupo" compact />
          </View>
        </View>
        <View className="flex-row items-end gap-1.5">
          <TextInput
            testID="whatsapp-texto"
            accessibilityLabel="Mensaje para el grupo"
            value={text}
            onChangeText={setText}
            maxLength={WHATSAPP_TEXT_MAX}
            multiline
            placeholder="Mensaje para el grupo"
            placeholderTextColor={colors['on-surface-variant']}
            className="max-h-[110px] min-h-[48px] flex-1 rounded-[24px] bg-surface px-4 py-3 text-[15.5px] text-on-surface"
          />
          <Pressable testID="whatsapp-enviar" accessibilityRole="button" accessibilityLabel="Enviar al grupo" disabled={empty || busy} onPress={() => void send()} className={`h-12 w-12 items-center justify-center rounded-full bg-en-linea ${empty || busy ? 'opacity-40' : ''}`}>
            {busy ? <ActivityIndicator size="small" color={colors.surface} /> : <Send size={19} color={colors.surface} />}
          </Pressable>
        </View>
        {error ? <Text testID="whatsapp-error" className="px-2 text-[13px] text-error">{error}</Text> : null}
      </View>
    </View>
  );
}

/** A failed send of files offers «Enviar de nuevo» with what did not reach the group (José 24/12). */
function retryOf(entry: WhatsappLogEntry, marks: ClientWhatsappView['marks'], send: (seqs: number[]) => void): (() => void) | undefined {
  const seqs = whatsappRetrySeqs(entry, marks);
  return seqs.length ? () => send(seqs) : undefined;
}

type PanelProps = { view: ClientWhatsappView | null; target: WhatsappTarget | null; messages: readonly ChatMessage[]; onChanged: () => void; onSendPending: (seqs: number[]) => void };

/** The «WhatsApp» tab: the group, what waits, what went (newest at the bottom), and the box that rises with the keyboard. */
export function ClientWhatsappPanel(props: PanelProps) {
  const { view, target } = props;
  const list = useRef<ScrollView>(null);
  const bySeq = new Map(props.messages.map((one) => [one.seq, one]));
  const group = view ? choiceOf(view, null)?.group.name : undefined;
  // What Obrix sent and what the group wrote, in one timeline (José 24/12).
  const timeline = view ? whatsappTimeline(view.log, view.group) : [];
  const manyGroups = new Set(view?.choices.map((one) => one.group.id)).size > 1;
  // The panel covers the chat, so the screen does not resize: it makes room for the keyboard itself, as the chat's bar
  // does (`ChatBottom`); a KeyboardAvoidingView here left the box under the keyboard (Maestro 23/12).
  const { height } = useReanimatedKeyboardAnimation();
  const lift = useAnimatedStyle(() => ({ paddingBottom: -height.value }));
  return (
    <Animated.View testID="pestana-whatsapp" style={[{ flex: 1 }, lift]}>
      <ScrollView ref={list} className="flex-1" contentContainerStyle={TAB_BODY} keyboardShouldPersistTaps="handled" onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
        <View className="gap-2" style={COLUMN}>
          {view === null ? <Text className="pt-10 text-center text-[14px] text-on-surface-variant">Cargando…</Text> : null}
          {group ? <GroupHeader name={group} reads={Boolean(view?.group)} people={whatsappPeopleLine(view?.group?.people ?? [])} /> : null}
          {view?.pending ? <PendingCard pending={view.pending} messages={props.messages} onSend={props.onSendPending} /> : null}
          {view && !timeline.length && !view.pending ? <Text testID="whatsapp-vacio" className="px-6 pt-8 text-center text-[14px] text-on-surface-variant">Aquí queda lo que se envía al grupo de WhatsApp del cliente.</Text> : null}
          {view ? timeline.map((item) => (item.side === 'mine' ? <LogEntry key={item.entry.id} entry={item.entry} bySeq={bySeq} onRetry={retryOf(item.entry, view.marks, props.onSendPending)} /> : <GroupMessage key={item.message.id} message={item.message} showGroup={manyGroups} />)) : null}
        </View>
      </ScrollView>
      {view && target && view.can_write ? <WriteBox view={view} target={target} onSent={props.onChanged} /> : null}
      {view && !view.can_write ? <Text testID="whatsapp-solo-admins" className="border-t border-outline/15 bg-background px-4 py-3 text-center text-[13px] text-on-surface-variant">{WHATSAPP_ADMIN_ONLY}</Text> : null}
    </Animated.View>
  );
}

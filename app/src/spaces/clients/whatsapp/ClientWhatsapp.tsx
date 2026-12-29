import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Camera, Check, Clock, RotateCw, Send, TriangleAlert, X } from 'lucide-react-native';
import { WHATSAPP_ADMIN_ONLY, WHATSAPP_CAPTION_MAX, whatsappEntryMedia, whatsappHeaderLine, whatsappOutgoing, whatsappPeopleLine, whatsappGroupFiles, whatsappTabGallery, whatsappTimeline, whatsappViewableOf, type WhatsappPending, whatsappFileThumbPath, type WhatsappMediaSource } from '@lilachat/shared';
import { GroupMessage, type TabPictureOpeners } from './WhatsappGroup';
import { WhatsappTabPictures } from './WhatsappTabPictures';
import { useChatFont } from '../../../ui/chatFont';
import { useColores } from '../../../ui/tema';
import { TAB_BODY } from '../ClientTabParts';
import type { ChatMessage } from '../../../chat/useChat';
import { GlassButton, PillButton, WritingBar, WritingPill } from '../../../chat/writingBar/WritingBar';
import { WritingField } from '../../../chat/writingBar/WritingField';
import { useWritingField } from '../../../chat/writingBar/useWritingField';
import { useArchivosDelChat } from '../../../chat/useArchivosDelChat';
import { descartarArchivo, reintentarArchivo } from '../../../chat/colaDeArchivos';
import type { ArchivoEnCola } from '../../../chat/colaDeArchivosMotor';
import { useWhatsappAttachments } from './useWhatsappAttachments';
import { useFileViewer } from '../useFileViewer';
import { whatsappGroupPdf } from '../../../chat/pdf/pdfSource';
import { whatsappGroupPlan } from '../../../chat/plan/planSource';
import { BASE_URL } from '../../../api/client';
import { COLUMN, GroupChip, MediaThumb, WaIcon } from './WhatsappParts';
import { reportWhatsappFailure } from './reportWhatsappFailure';
import { choiceOf, entryMeta, filesLine, groupOf, logThumbOf, retryOfEntry, runWhatsappRetry, writeToWhatsapp, type ClientWhatsappView, type OpenWhatsappSheet, type WhatsappLogEntry, type WhatsappTarget } from './clientWhatsappStore';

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

type EntryRetry = { onRetry?: () => void; busy: boolean; error?: string };

/**
 * One's own bubble tinted WhatsApp green (José 29/12: as a channel's photo bubble): its photos and videos whole, one
 * with its shape or several as the chat's album, a document as its small tile, and the caption at the chat's size.
 */
function LogEntry(props: { entry: WhatsappLogEntry; bySeq: ReadonlyMap<number, ChatMessage>; retry: EntryRetry; pictures: TabPictureOpeners }) {
  const { entry, retry } = props;
  const colors = useColores();
  const font = useChatFont();
  const problem = retry.error ?? (entry.status === 'failed' ? entry.message : undefined);
  const media = entry.kind === 'files' ? whatsappEntryMedia(entry, props.pictures.lookup) : { pictures: [], others: [] };
  const pictured = media.pictures.length > 0;
  return (
    <Animated.View entering={FadeIn.duration(300)} testID={`whatsapp-entrada-${entry.id}`} accessibilityLabel={entry.kind === 'files' ? filesLine(entry) : undefined} className={`max-w-[84%] gap-1.5 self-end rounded-[20px] rounded-br-md bg-en-linea/15 pb-1.5 ${pictured ? 'px-1 pt-1' : 'px-3 pt-2'}`}>
      {pictured ? <WhatsappTabPictures pictures={media.pictures} seqOf={props.pictures.seqOf} onOpen={props.pictures.onOpen} /> : null}
      {media.others.length ? (
        <View className={`flex-row flex-wrap ${pictured ? 'px-2' : ''}`} style={{ gap: 3, maxWidth: LOG_THUMB * 4 + 9 }}>
          {media.others.map((one) => <MediaThumb key={`${one.seq}-${one.file ?? ''}`} message={logThumbOf(one, props.bySeq)} side={LOG_THUMB} radius={8} />)}
        </View>
      ) : null}
      <View className={`gap-1.5 ${pictured ? 'px-2' : ''}`}>
        {entry.text ? <Text testID={`whatsapp-texto-${entry.id}`} selectable className="text-on-surface" style={{ fontSize: font.size, lineHeight: font.line }}>{entry.text}</Text> : null}
        <View className="flex-row items-center justify-end gap-1.5" accessibilityLabel={STATUS_LABEL[entry.status]}>
          <Text className="text-[11.5px] text-on-surface-variant">{entryMeta(entry)}</Text>
          <StatusMark status={entry.status} />
        </View>
        {problem ? <Text testID={`whatsapp-reintento-error-${entry.id}`} className="text-[12px] text-error">{problem}</Text> : null}
        {retry.onRetry ? (
          <Pressable testID={`whatsapp-reintentar-${entry.id}`} onPress={retry.onRetry} disabled={retry.busy} accessibilityRole="button" accessibilityState={{ busy: retry.busy, disabled: retry.busy }} className={`h-9 flex-row items-center gap-1.5 self-end rounded-full bg-en-linea px-4 ${retry.busy ? 'opacity-60' : ''}`}>
            {retry.busy ? <ActivityIndicator size="small" color={colors.surface} /> : <Send size={15} color={colors.surface} />}
            <Text className="text-[13.5px] font-extrabold text-surface">Enviar de nuevo</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

type Queued = { archivo: ArchivoEnCola; progreso?: number };
const kindOfMime = (mime: string): string => (mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : 'file');

/**
 * A send from the box still going up (José 24/12): its own bubble with the phone's copies, «Subiendo…» while the
 * queue takes it and, if a file was refused, why, with «Reintentar» and «Quitar». Once all of it is up the server
 * lists it in the log, and this one leaves.
 */
function OutgoingEntry(props: { items: readonly Queued[] }) {
  const colors = useColores();
  const failed = props.items.filter((one) => one.archivo.fallo);
  const caption = props.items.map((one) => one.archivo.caption).find(Boolean);
  return (
    <Animated.View entering={FadeIn.duration(300)} testID="whatsapp-subiendo" className="max-w-[84%] gap-1.5 self-end rounded-[20px] rounded-br-md bg-en-linea/15 px-3 pb-1.5 pt-2">
      <View className="flex-row flex-wrap" style={{ gap: 3, maxWidth: LOG_THUMB * 4 + 9 }}>
        {props.items.map(({ archivo }) => <MediaThumb key={archivo.clientKey} message={{ seq: -1, kind: kindOfMime(archivo.mimeType), clientKey: archivo.clientKey, media: { url: archivo.uri, mime: archivo.mimeType, fileName: archivo.fileName } }} side={LOG_THUMB} radius={8} />)}
      </View>
      {caption ? <Text className="text-[15px] text-on-surface">{caption}</Text> : null}
      <View className="flex-row items-center justify-end gap-1.5">
        <Text className={`text-[11.5px] ${failed.length ? 'text-error' : 'text-on-surface-variant'}`}>{failed[0]?.archivo.fallo ?? 'Subiendo…'}</Text>
        {failed.length ? <TriangleAlert size={14} color={colors.error} /> : <SendingClock />}
      </View>
      {failed.length ? (
        <View className="flex-row justify-end gap-2">
          <Pressable testID="whatsapp-subida-quitar" accessibilityRole="button" onPress={() => failed.forEach((one) => void descartarArchivo(one.archivo.clientKey))} className="h-9 flex-row items-center gap-1.5 rounded-full bg-surface px-4">
            <X size={15} color={colors['on-surface']} />
            <Text className="text-[13.5px] font-bold text-on-surface">Quitar</Text>
          </Pressable>
          <Pressable testID="whatsapp-subida-reintentar" accessibilityRole="button" onPress={() => failed.forEach((one) => void reintentarArchivo(one.archivo.clientKey))} className="h-9 flex-row items-center gap-1.5 rounded-full bg-en-linea px-4">
            <RotateCw size={15} color={colors.surface} />
            <Text className="text-[13.5px] font-extrabold text-surface">Reintentar</Text>
          </Pressable>
        </View>
      ) : null}
    </Animated.View>
  );
}

/**
 * The box (José 24/12): the chat's own writing bar, aimed at the group — the clip with the gallery and documents,
 * the camera in the pill, the waiting thumbnails over the text, and the green send. A text goes to the group at once;
 * photos, videos and files go through the chat's queue with what is typed as their caption.
 */
function WriteBox(props: { view: ClientWhatsappView; target: WhatsappTarget; chatId: string; onSent: () => void }) {
  const colors = useColores();
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useWritingField(() => undefined);
  const choice = choiceOf(props.view, key);
  const attach = useWhatsappAttachments({
    chatId: props.chatId,
    choice: () => choice ?? null,
    takeText: () => {
      const typed = field.latest();
      field.clear();
      return typed;
    },
    onError: (text) => setError(text || null),
  });
  if (!choice) return null;
  const idle = (!field.shape.conTexto && !attach.hasStaged) || busy;
  const send = async () => {
    const clean = field.latest().trim();
    if (busy) return;
    if (attach.hasStaged) {
      field.clear();
      setError(null);
      return attach.sendStaged(clean.slice(0, WHATSAPP_CAPTION_MAX));
    }
    if (!clean) return;
    setBusy(true);
    setError(null);
    const failed = await writeToWhatsapp(props.target, { text: clean, ...groupOf(choice) });
    setBusy(false);
    if (failed) return setError(failed);
    field.clear();
    props.onSent();
  };
  return (
    <View className="border-t border-outline/15 bg-background pb-3 pt-2">
      <View className="gap-1.5" style={COLUMN}>
        <View className="flex-row items-center gap-1.5 px-4">
          <Text numberOfLines={1} className="shrink-0 text-[12.5px] text-on-surface-variant">Escribes como la empresa en</Text>
          <View className="min-w-0 shrink">
            <GroupChip choices={props.view.choices} choice={choice} onChange={setKey} testID="whatsapp-grupo" compact />
          </View>
        </View>
        <WritingBar bottom={0}>
          <GlassButton testID="whatsapp-adjuntar" label="Adjuntar para el grupo" onPress={attach.openSheet} />
          <WritingPill strip={attach.strip} trail={field.shape.vacio && !attach.hasStaged ? <PillButton testID="whatsapp-camara" label="Tomar una foto para el grupo" Icon={Camera} onPress={attach.openCamera} /> : null}>
            <WritingField field={field} testID="whatsapp-texto" placeholder="Mensaje para el grupo" />
          </WritingPill>
          <Pressable testID="whatsapp-enviar" accessibilityRole="button" accessibilityLabel="Enviar al grupo" disabled={idle} onPress={() => void send()} className={`h-[50px] w-[50px] items-center justify-center rounded-full bg-en-linea ${idle ? 'opacity-40' : ''}`}>
            {busy ? <ActivityIndicator size="small" color={colors.surface} /> : <Send size={21} color={colors.surface} />}
          </Pressable>
        </WritingBar>
        {error ? <Text testID="whatsapp-error" className="px-4 text-[13px] text-error">{error}</Text> : null}
      </View>
      {attach.overlays}
    </View>
  );
}

/**
 * «Enviar de nuevo» of a failed line: a person's photos open the sheet with what did not go and the line's message
 * (José 24/12, 26/12: the message was lost); a bot's
 * photo or video posts its own send again, with its message and group (José 25/12: it took the person's path and
 * did nothing). The new line and the marks come back by the socket; a refusal stays under the line.
 */
function useLogRetry(view: ClientWhatsappView | null, target: WhatsappTarget | null, onSendPending: OpenWhatsappSheet, onChanged: () => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  return (entry: WhatsappLogEntry): EntryRetry => {
    const retry = view && target ? retryOfEntry(entry, view) : null;
    const run = async () => {
      if (!retry || !target || busy) return;
      setBusy(entry.id);
      const failed = await runWhatsappRetry(target, retry, onSendPending, reportWhatsappFailure);
      setBusy(null);
      // An empty one clears the last refusal of that line.
      setErrors((before) => ({ ...before, [entry.id]: failed ?? '' }));
      if (!failed && retry.kind === 'post') onChanged();
    };
    return { ...(retry ? { onRetry: () => void run() } : {}), busy: busy === entry.id, ...(errors[entry.id] ? { error: errors[entry.id] } : {}) };
  };
}

/**
 * Every photo and video of the tab as one gallery (José 29/12): what Obrix sent and what the group wrote, in order.
 * `seqOf` gives a picture's place (1, 2…; 0 when it is none), `onOpen` opens the chat's viewer there.
 */
function useTabPictures(timeline: ReturnType<typeof whatsappTimeline<WhatsappLogEntry>>, lookup: ReadonlyMap<number, WhatsappMediaSource>, open: ReturnType<typeof useFileViewer>['open']): TabPictureOpeners {
  const gallery = whatsappTabGallery(timeline, lookup);
  const places = new Map(gallery.map((picture, index) => [picture.key, index + 1]));
  const files = gallery.map(whatsappViewableOf);
  const onOpen = (seq: number) => {
    const file = files[seq - 1];
    if (file) open(file, files);
  };
  return { lookup, seqOf: (key) => places.get(key) ?? 0, onOpen };
}

type PanelProps = { view: ClientWhatsappView | null; target: WhatsappTarget | null; chatId: string; messages: readonly ChatMessage[]; onChanged: () => void; onSendPending: OpenWhatsappSheet };

/** The «WhatsApp» tab: the group, what waits, what went (newest at the bottom), and the box that rises with the keyboard. */
export function ClientWhatsappPanel(props: PanelProps) {
  const { view, target } = props;
  const list = useRef<ScrollView>(null);
  const toEnd = () => list.current?.scrollToEnd({ animated: false });
  const bySeq = new Map(props.messages.map((one) => [one.seq, one]));
  const group = view ? choiceOf(view, null)?.group.name : undefined;
  // What Obrix sent and what the group wrote, in one timeline (José 24/12).
  const timeline = view ? whatsappTimeline(view.log, view.group) : [];
  const manyGroups = new Set(view?.choices.map((one) => one.group.id)).size > 1;
  // A group photo or video opens in the chat's viewer, swiping among the group's (José 25/12: it left the app and the APK restarted).
  const viewer = useFileViewer();
  const retryOf = useLogRetry(view, target, props.onSendPending, props.onChanged);
  const groupFiles = useMemo(() => whatsappGroupFiles(view?.group?.messages ?? []), [view?.group]);
  const groupMessage = (id: string) => view?.group?.messages.find((one) => one.id === id);
  const pictures = useTabPictures(timeline, bySeq, viewer.open);
  // José 29/12: a Word, Excel or plan of the group shows as the PDF the server makes of it, for this admin only.
  const cadCard = target ? { jwt: target.jwt, thumbUrlOf: (id: string) => `${BASE_URL}${whatsappFileThumbPath(target.spaceId, target.clientId, id)}`, notice: viewer.say } : undefined;
  const openGroupPdf = (id: string) => {
    const message = groupMessage(id);
    const served = message && target ? whatsappGroupPdf(message, target, BASE_URL) : null;
    if (served) viewer.openServedPdf(served);
  };
  const openGroupFile = (id: string) => {
    const message = groupMessage(id);
    // A plan opens in the plan viewer (José 29/12); its chip shows the PDF.
    const plan = message && target ? whatsappGroupPlan(message, target, BASE_URL) : null;
    if (plan) return viewer.openServedPlan(plan);
    const served = message && target ? whatsappGroupPdf(message, target, BASE_URL) : null;
    if (served) return viewer.openServedPdf(served);
    // A photo or video swipes across every picture of the tab (José 29/12); a document among the group's files.
    const seq = pictures.seqOf(id);
    if (seq > 0) return pictures.onOpen(seq);
    const tapped = groupFiles.find((one) => one.id === id);
    if (tapped) viewer.open(tapped.file, groupFiles.map((one) => one.file));
  };
  // What the box sent and is still going up, one bubble per send (José 24/12).
  const queued = useArchivosDelChat(props.chatId);
  const outgoing = whatsappOutgoing(queued.map((one) => ({ ...one, whatsapp: one.archivo.whatsapp })));
  // The panel covers the chat, so the screen does not resize: it makes room for the keyboard itself, as the chat's bar
  // does (`ChatBottom`); a KeyboardAvoidingView here left the box under the keyboard (Maestro 23/12).
  const { height } = useReanimatedKeyboardAnimation();
  const lift = useAnimatedStyle(() => ({ paddingBottom: -height.value }));
  return (
    <Animated.View testID="pestana-whatsapp" style={[{ flex: 1 }, lift]}>
      {/* The newest stays in sight when the list grows and when the box over it grows or shrinks (its waiting thumbnails, the keyboard). */}
      <ScrollView ref={list} className="flex-1" contentContainerStyle={TAB_BODY} keyboardShouldPersistTaps="handled" onContentSizeChange={toEnd} onLayout={toEnd}>
        <View className="gap-2" style={COLUMN}>
          {view === null ? <Text className="pt-10 text-center text-[14px] text-on-surface-variant">Cargando…</Text> : null}
          {group ? <GroupHeader name={group} reads={Boolean(view?.group)} people={whatsappPeopleLine(view?.group?.people ?? [])} /> : null}
          {view?.pending ? <PendingCard pending={view.pending} messages={props.messages} onSend={props.onSendPending} /> : null}
          {view && !timeline.length && !view.pending ? <Text testID="whatsapp-vacio" className="px-6 pt-8 text-center text-[14px] text-on-surface-variant">Aquí queda lo que se envía al grupo de WhatsApp del cliente.</Text> : null}
          {view ? timeline.map((item) => (item.side === 'mine' ? <LogEntry key={item.entry.id} entry={item.entry} bySeq={bySeq} retry={retryOf(item.entry)} pictures={pictures} /> : <GroupMessage key={item.message.id} message={item.message} showGroup={manyGroups} onOpen={openGroupFile} onOpenPdf={openGroupPdf} cad={cadCard} pictures={pictures} />)) : null}
          {outgoing.map((one) => <OutgoingEntry key={one.batch} items={one.items} />)}
        </View>
      </ScrollView>
      {view && target && view.can_write ? <WriteBox view={view} target={target} chatId={props.chatId} onSent={props.onChanged} /> : null}
      {viewer.notice ? <Text testID="whatsapp-visor-aviso" className="px-4 pb-1 text-center text-[13px] text-error">{viewer.notice}</Text> : null}
      {view && !view.can_write ? <Text testID="whatsapp-solo-admins" className="border-t border-outline/15 bg-background px-4 py-3 text-center text-[13px] text-on-surface-variant">{WHATSAPP_ADMIN_ONLY}</Text> : null}
      {viewer.viewer}
    </Animated.View>
  );
}

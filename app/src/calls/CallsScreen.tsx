import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { ArrowDownLeft, ArrowUpRight, Phone, PhoneMissed, RotateCw, Video, type LucideIcon } from 'lucide-react-native';
import { callDirection, callLineText, callLinesOf, formatChatTimestamp, formatPhoneDisplay, isGroupCall, leerValorDeLlamada, nombreDeContacto, type CallDirection, type CallFilter, type CallHistoryEntry } from '@lilachat/shared';
import type { ChatSummary } from '../api/client';
import { BASE_URL } from '../api/client';
import { jsonCall } from '../api/jsonCall';
import { agendaGet, type AgendaEvent } from '../agenda/agendaApi';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { callsCache, dataOf, useCached, type CallsPage } from '../spaces/spaceCache';
import { Avatar } from '../ui/Avatar';
import { ChannelTile } from '../ui/ChannelTile';
import { CardSlice } from '../ui/CardSlice';
import { cardListItems, type CardListItem } from '../ui/cardList';
import { SectionLabel } from '../ui/SectionLabel';
import { Segmentado } from '../ui/Segmentado';
import { useAlVolver } from '../ui/useAlVolver';
import { reportarError } from '../ui/reportarError';
import { useColores } from '../ui/tema';
import { answerShape, callRowKey, callSections, drawableCallsPage, type CallRow } from './callList';
import { useLlamadas } from './ProveedorDeLlamadas';
import { ScheduledCallRow } from './ScheduledCallRow';

const FILTERS = [
  { key: 'all' as const, etiqueta: 'Todas', testID: 'llamadas-todas' },
  { key: 'missed' as const, etiqueta: 'Perdidas', testID: 'llamadas-perdidas' },
  { key: 'scheduled' as const, etiqueta: 'Programadas', testID: 'llamadas-programadas' },
];
const EMPTY: Record<CallFilter, { title: string; text: string }> = {
  all: { title: 'Sin llamadas', text: 'Las llamadas de tus chats aparecen aquí. Para llamar, abre un chat y toca el teléfono.' },
  missed: { title: 'Ninguna perdida', text: 'No tienes llamadas perdidas.' },
  scheduled: { title: 'Nada programado', text: 'Programa una llamada desde el teléfono de un chat con una persona.' },
};
const LOAD_ERROR = 'No se pudieron cargar las llamadas.';
const ROW_PICTURE_DP = 48;
const DIRECTION_ICON: Record<CallDirection, LucideIcon> = { incoming: ArrowDownLeft, outgoing: ArrowUpRight, unanswered: ArrowUpRight, missed: PhoneMissed };

/**
 * A 2xx without its lists is a failure, never a page (31/12: a page without
 * `calls` was kept for 30 s and on disk, and took the tab down). It is
 * reported with its shape, so the next one says which answer it was.
 */
const fetchCalls = (jwt: string) => async (): Promise<CallsPage> => {
  const [history, events] = await Promise.all([jsonCall<unknown>(`${BASE_URL}/api/calls/history`, jwt), agendaGet<{ events?: unknown }>('/events', jwt)]);
  const body = dataOf(history, LOAD_ERROR);
  const calls = callLinesOf(body);
  if (!calls) {
    reportarError('llamadas', new Error(`GET /api/calls/history 2xx without calls (${answerShape(body)})`));
    throw new Error(LOAD_ERROR);
  }
  const listed = dataOf(events, LOAD_ERROR).events;
  if (!Array.isArray(listed)) throw new Error(LOAD_ERROR);
  return { calls, scheduled: (listed as AgendaEvent[]).filter((event) => event.call) };
};

type CallsScreenProps = { jwt: string; myUserId: string; active: boolean; /** The chat as its list has it, when the phone knows it. */ chatOf: (chatId: string) => ChatSummary | undefined; onOpenChat: (chatId: string) => void };

/**
 * «Llamadas» (José 16/12, prototype `callsList`; the web has it since pending
 * 38): the call lines of all my chats, personal and of my spaces, and the
 * scheduled calls. It is read on coming back to the tab, when a call ends and
 * on pulling down, never on a timer.
 */
export function CallsScreen(props: CallsScreenProps) {
  const { hayLlamada } = useLlamadas();
  const [filter, setFilter] = useState<CallFilter>('all');
  const page = useCached(callsCache, `${props.myUserId}:calls`, fetchCalls(props.jwt), props.active);
  useAlVolver(props.active && !hayLlamada, page.refresh);
  const [pulled, setPulled] = useState(false);
  useEffect(() => {
    if (!page.loading) setPulled(false);
  }, [page.loading]);
  // A kept copy without its lists (31/12) draws empty and is asked for again, once per copy.
  const shown = useMemo(() => drawableCallsPage(page.value), [page.value]);
  const { refresh } = page;
  useEffect(() => {
    if (props.active && shown && !shown.whole) refresh();
  }, [props.active, shown, refresh]);
  // Each answer is a new object: the sections are made again with it, and so is «what is still to come».
  const items = useMemo(() => (shown ? cardListItems(callSections({ ...shown.page, filter, now: Date.now() }), callRowKey) : null), [shown, filter]);

  const head = (
    <>
      {page.error ? <RetryBand saved={items !== null} onRetry={page.refresh} /> : null}
      <View className="px-3 pb-3 pt-1">
        <Segmentado opciones={FILTERS} valor={filter} onCambiar={setFilter} />
      </View>
    </>
  );
  if (items === null) {
    return (
      <Frame>
        {head}
        {page.error ? null : <View testID="llamadas-cargando" className="mx-3 h-[272px] rounded-[26px] bg-surface" />}
      </Frame>
    );
  }
  return (
    <Frame>
      <FlashList
        testID="lista-llamadas"
        // A filter changes the rows: it starts at its top, not where the last one was.
        maintainVisibleContentPosition={{ disabled: true }}
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => (item.kind === 'label' ? 'label' : item.row.type)}
        ListHeaderComponent={head}
        ListEmptyComponent={<EmptyCalls filter={filter} />}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={pulled} onRefresh={() => { setPulled(true); page.refresh(); }} />}
        renderItem={({ item }) => <ListedCall item={item} chatOf={props.chatOf} onOpenChat={props.onOpenChat} />}
      />
    </Frame>
  );
}

const Frame = ({ children }: { children: ReactNode }) => <View testID="pantalla-llamadas" className="flex-1 bg-background">{children}</View>;

function RetryBand({ saved, onRetry }: { saved: boolean; onRetry: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="llamadas-error" onPress={onRetry} className="mx-3 mb-3 min-h-[44px] flex-row items-center gap-2 rounded-2xl bg-error/10 px-4 py-3">
      <RotateCw size={16} color={colors.error} />
      <Text className="flex-1 text-[13px] text-error">{`${saved ? 'No se pudo actualizar.' : LOAD_ERROR} Toca para reintentar.`}</Text>
    </Pressable>
  );
}

function EmptyCalls({ filter }: { filter: CallFilter }) {
  const colors = useColores();
  return (
    <View testID="llamadas-vacio" className="items-center px-8 pt-16">
      <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10">
        <Phone size={28} color={colors.primary} />
      </View>
      <Text className="mt-4 text-lg font-semibold text-on-surface">{EMPTY[filter].title}</Text>
      <Text className="mt-1 text-center text-sm leading-5 text-on-surface-variant">{EMPTY[filter].text}</Text>
    </View>
  );
}

function ListedCall({ item, chatOf, onOpenChat }: Pick<CallsScreenProps, 'chatOf' | 'onOpenChat'> & { item: CardListItem<CallRow> }) {
  if (item.kind === 'label') return <SectionLabel title={item.title} />;
  return (
    <CardSlice first={item.first} last={item.last}>
      {item.row.type === 'call' ? <CallLineRow line={item.row.line} chat={chatOf(item.row.line.chatId)} onOpen={onOpenChat} /> : <ScheduledCallRow event={item.row.event} onOpen={onOpenChat} />}
    </CardSlice>
  );
}

/** My own name for the chat first (my phone book), then the server's. */
function callName(line: CallHistoryEntry, chat: ChatSummary | undefined): string {
  return nombreDeContacto({ delServidor: chat?.name ?? line.title, telefono: chat?.phone ?? line.phone, agenda: agendaPorTelefono() }) || formatPhoneDisplay(line.phone ?? '') || 'Conversación';
}

function CallLineRow({ line, chat, onOpen }: { line: CallHistoryEntry; chat: ChatSummary | undefined; onOpen: (chatId: string) => void }) {
  const colors = useColores();
  const direction = callDirection(line);
  const record = leerValorDeLlamada(line.valor);
  if (!direction || !record) return null;
  const name = callName(line, chat);
  const group = isGroupCall(line, chat?.kind);
  const missed = direction === 'missed';
  const KindIcon = record.video ? Video : Phone;
  const LineIcon = record.personas ? KindIcon : DIRECTION_ICON[direction];
  return (
    <Pressable testID={`llamada-${line.chatId}-${line.seq}`} onPress={() => onOpen(line.chatId)} android_ripple={{ color: colors.outline }} className="min-h-[68px] flex-row items-center gap-3 py-2.5 pl-4 pr-3">
      {chat?.channel ? <ChannelTile name={chat.name} isPrivate={chat.channel.visibility === 'private'} size={ROW_PICTURE_DP} /> : <Avatar nombre={name} foto={chat?.avatarUrl} tamano={ROW_PICTURE_DP} group={group} />}
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className={`text-[16px] font-bold ${missed ? 'text-error' : 'text-on-surface'}`}>{name}</Text>
        <View className="mt-0.5 flex-row items-center gap-1">
          <LineIcon size={15} color={missed ? colors.error : colors['on-surface-variant']} />
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[14px] text-on-surface-variant">{callLineText(line)}</Text>
        </View>
      </View>
      <Text className="text-[12px] text-on-surface-variant">{formatChatTimestamp(line.at)}</Text>
      <CallBackButton testID={`llamar-${line.chatId}-${line.seq}`} chatId={line.chatId} name={name} video={record.video} group={group} />
    </Pressable>
  );
}

/** Calls back with the same kind, voice or video; a group opens its group call. Off while another call goes on. */
function CallBackButton(props: { testID: string; chatId: string; name: string; video: boolean; group: boolean }) {
  const colors = useColores();
  const { llamar, callGroup, hayLlamada } = useLlamadas();
  const Icon = props.video ? Video : Phone;
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={`${props.video ? 'Videollamada' : 'Llamar'} a ${props.name}`} disabled={hayLlamada} onPress={() => (props.group ? callGroup : llamar)(props.chatId, props.name, props.video)} android_ripple={{ color: colors.outline, borderless: true }} className={`h-11 w-11 items-center justify-center rounded-full ${hayLlamada ? 'opacity-40' : ''}`}>
      <Icon size={22} color={colors.primary} />
    </Pressable>
  );
}

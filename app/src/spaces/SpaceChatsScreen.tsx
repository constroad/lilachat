import { memo, useCallback, useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { BackHandler, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { Archive, AtSign, ChevronDown, ChevronRight, Hash, Inbox, Link2, Lock, MessagesSquare, Plus, Search, UserPlus } from 'lucide-react-native';
import { anyChatUnread, canManageMembers, channelToneOf, clientChatIds, formatChatTimestamp, nombreDeContacto, resolveChatPreview, spaceListReady, spaceSections, splitArchived, splitClients, type ActivityType, type ClientWorkspace, type SpaceSection as SpaceSectionOf, type SpaceSectionKey } from '@lilachat/shared';
import type { ChatSummary } from '../api/client';
import { BarraDeSeleccionDeChats } from '../chat/BarraDeSeleccionDeChats';
import { FilaDeChat, PendingMarker } from '../chat/FilaDeChat';
import { ReadAllRow } from '../chat/ReadAllRow';
import { useAccionesDeSeleccion } from '../chat/useAccionesDeSeleccion';
import { useChatSelection } from '../chat/useChatSelection';
import { openChatNow } from '../chat/openChatNow';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { useAlVolver } from '../ui/useAlVolver';
import { useColores } from '../ui/tema';
import { fetchSpaceChats, spaceChatsCache, useCached } from './spaceCache';
import { useSpaceChatsLive } from './useSpaceChatsLive';
import { usePrefetchUnread, warmBeforeOpen } from '../chat/prefetchUnread';
import { AppsSection } from './apps/AppsSection';
import type { SpaceApps } from './apps/useSpaceApps';
import { useSpaceClients } from './clients/useSpaceClients';
import { ClientsSection } from './clients/ClientsSection';
import { ArchivedClientsScreen } from './clients/ArchivedClientsScreen';
import { SharedSectionTitle, ShareInvitesCard } from './SharedChannelsApp';
import { askMuteDuration } from '../chat/askMuteDuration';
import { useRenderCost } from '../diagnostico/frameMonitor';
import { useDisposicion } from '../ui/useDisposicion';
import { AVATAR_TONE_CLASS } from '../ui/Avatar';
import { SCROLL_EVENT_THROTTLE_MS } from '../ui/compactHeader';
import { useChatsListScroll, useChatsListTop } from '../ui/ChatsHeader';
import Animated from 'react-native-reanimated';
import { CARD_CLASS, SECTION_CLASS, SECTION_HEADER_CLASS, SECTION_LABEL_CLASS } from '../ui/oneUi';

const NO_ACTIVITY = { mentions: 0, threads: 0 };

/**
 * The chats of a company space by sections, like Slack (E1/E2; design
 * `s-03-lista-con-secciones`): CANALES as short rows with «+ Agregar canal»,
 * GRUPOS and MENSAJES DIRECTOS as in the personal list, each section folded
 * with its arrow. Every chat here opens in the Slack format. The design's
 * Hilos and Menciones chips come with the mentions tab.
 */
export type WorkspaceLink = 'directory' | 'members' | 'requests' | 'settings';

export function SpaceChatsScreen(props: { space: ClientWorkspace; jwt: string; myUserId: string; active: boolean; openChatId: string | null; reloadKey?: number; onOpenChat: (chat: ChatSummary) => void; onChannels: () => void; onInvite: () => void; onWorkspace: (link: WorkspaceLink) => void; onNewDirect: () => void; onChats?: (chats: ChatSummary[]) => void; onRefresh?: () => void; onActivity: (tab: ActivityType) => void; apps?: SpaceApps; onExploreApps?: () => void }) {
  useRenderCost('lista-espacio');
  const listTop = useChatsListTop();
  const onListScroll = useChatsListScroll();
  const colors = useColores();
  const { space, jwt, myUserId, onOpenChat } = props;
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [folded, setFolded] = useState<ReadonlySet<SpaceSectionKey>>(new Set());
  // The space's list (and its chips) paints at once from what was seen and refreshes behind (22/10).
  const key = `${space.id}:chats`;
  // Covered by an open chat (not beside it, on a tablet): its messages show here on return (plan 1, F4).
  const { dosPaneles } = useDisposicion();
  const page = useCached(spaceChatsCache, key, fetchSpaceChats(jwt, space.id), true, () => openChatNow() !== null && !dosPaneles);
  const chats = page.value?.chats ?? null;
  const activity = page.value?.activity ?? NO_ACTIVITY;
  const failed = !page.value && Boolean(page.error);
  const { refresh } = page;
  const load = useCallback(async () => {
    await spaceChatsCache.revalidate(key, fetchSpaceChats(jwt, space.id), { force: true });
  }, [key, jwt, space.id]);
  useEffect(() => {
    if (props.reloadKey) refresh();
  }, [props.reloadKey, refresh]);
  const { onChats } = props;
  useEffect(() => {
    if (chats) onChats?.(chats);
  }, [chats, onChats]);
  useAlVolver(props.active, () => refresh());
  useSpaceChatsLive(key, myUserId, load);
  // A channel with unread opens with them already on the phone, at the divider (José 12/12).
  usePrefetchUnread(chats, props.openChatId, jwt);

  // Holding a group or a 1:1 selects it, like the personal list: archive, pin, mute, read, leave.
  const selection = useChatSelection(chats);
  const batch = useAccionesDeSeleccion({ jwt, seleccionados: selection.selectedChats, limpiarSeleccion: selection.clear, recargar: load });
  useEffect(() => {
    if (!selection.selecting) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      selection.clear();
      return true;
    });
    return () => subscription.remove();
  }, [selection.selecting, selection.clear]);

  const agenda = agendaPorTelefono();
  const title = useCallback((chat: ChatSummary) => nombreDeContacto({ delServidor: chat.name, telefono: chat.phone, agenda }) || 'Conversación', [agenda]);
  const [openArchived, setOpenArchived] = useState(false);
  // An archived chat leaves the sections, like in the personal list; «Archivados» shows them.
  const split = useMemo(() => splitArchived(chats ?? [], openArchived), [chats, openArchived]);
  // Pending 21: the client channels leave «Canales» for «Clientes» and its «Archivados» (designs f-01, f-02).
  const clients = useSpaceClients(jwt, space.id, useMemo(() => (chats ?? []).filter((chat) => chat.kind === 'group').map((chat) => chat.id).join(','), [chats]));
  const ready = spaceListReady({ chats, clients });
  const [foldedClients, setFoldedClients] = useState(false);
  const [openArchivedClients, setOpenArchivedClients] = useState(false);
  const clientIds = useMemo(() => clientChatIds(clients ?? []), [clients]);
  const sections = useMemo(() => {
    const visible = split.shown.filter((chat) => !clientIds.has(chat.id) && (!query.trim() || title(chat).toLowerCase().includes(query.trim().toLowerCase())));
    return spaceSections(visible.map((chat) => ({ ...chat, lastAt: chat.lastMessage?.at })));
  }, [split, query, title, clientIds]);
  // The list's search reaches the clients too; ClientsSection pages them (José 29/10).
  const clientSplit = useMemo(() => splitClients(clients ?? [], (chats ?? []).map((chat) => ({ ...chat, lastAt: chat.lastMessage?.at }))), [clients, chats]);
  const toggle = (key: SpaceSectionKey) => setFolded((before) => {
    const next = new Set(before);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });
  const tapRow = useCallback((chat: ChatSummary) => (selection.selecting ? selection.toggle(chat.id) : onOpenChat(chat)), [selection.selecting, selection.toggle, onOpenChat]);
  // «Apps» (design e-23) also under the welcome: someone just added, in no channel yet, already has the space's apps.
  const appsSection = (appChats: ChatSummary[]) =>
    props.apps ? (
      <AppsSection
        key="apps"
        chats={appChats}
        apps={props.apps}
        folded={folded.has('apps')}
        openChatId={props.openChatId}
        onToggle={() => toggle('apps')}
        onExplore={() => props.onExploreApps?.()}
        renderChat={(chat, app) => <FilaDeChat key={chat.id} chat={chat} titulo={app?.name ?? title(chat)} miUserId={props.myUserId} marcado={selection.selected.has(chat.id)} enLinea={false} escribiendo={false} onTocar={tapRow} onMantener={selection.toggle} open={chat.id === props.openChatId} app={{ avatarUrl: app?.avatarUrl }} />}
      />
    ) : null;

  return (
    <Animated.ScrollView testID="lista-del-espacio" contentContainerStyle={{ paddingBottom: 96 }} keyboardShouldPersistTaps="handled" onScroll={onListScroll} scrollEventThrottle={SCROLL_EVENT_THROTTLE_MS} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); props.onRefresh?.(); void load().finally(() => setRefreshing(false)); }} />}>
      {/* «Chats» scrolls with the list and folds into the bar (One UI, 15/12). */}
      {listTop?.title}
      {selection.selecting ? (
        <BarraDeSeleccionDeChats
          cantidad={selection.selected.size}
          acciones={selection.actions}
          onCancelar={selection.clear}
          onLectura={(read) => void batch.cambiarLectura(read)}
          onFijar={(pinned) => void batch.aplicarAjuste({ pinned })}
          onSilenciar={(muted) => (muted ? askMuteDuration((muteFor) => void batch.aplicarAjuste({ muted, muteFor })) : void batch.aplicarAjuste({ muted }))}
          onArchivar={(archived) => void batch.aplicarAjuste({ archived })}
          onSalir={() => void batch.salirDeGrupos()}
          onEliminar={batch.eliminarChats}
        />
      ) : (
        <View className="mx-3 mb-2.5 h-[46px] flex-row items-center gap-2.5 rounded-full bg-surface px-4">
          <Search size={20} color={colors['on-surface-variant']} />
          <TextInput testID="buscar-en-espacio" value={query} onChangeText={setQuery} placeholder={`Buscar en ${space.name}`} placeholderTextColor={colors['on-surface-variant']} className="flex-1 text-[15px] text-on-surface" />
        </View>
      )}
      {/* «Hilos» and «Menciones» as one card of two halves (One UI, 15/12), with what is new: they open «Menciones y actividad» (e-19). */}
      <ActivityCard activity={activity} onActivity={props.onActivity} />
      {ready && chats && anyChatUnread(chats) ? <ReadAllRow jwt={props.jwt} workspaceId={space.id} onDone={() => void load()} /> : <View className="h-3" />}
      <PendingRequestsRow space={space} onOpen={props.onWorkspace} />
      {failed && chats === null ? (
        <Pressable onPress={() => void load()} className="mx-4 mt-3 rounded-xl bg-error/10 px-4 py-3"><Text className="text-[13px] text-error">No se pudo cargar el espacio. Toca para reintentar.</Text></Pressable>
      ) : null}
      {!ready && !failed ? [0, 1, 2, 3].map((index) => <View key={index} className="mx-4 mb-2 h-12 rounded-xl bg-surface-variant" />) : null}
      {ready && chats?.length === 0 && !query ? (
        <View testID="espacio-vacio" className="mx-4 mt-2 rounded-2xl border border-outline/15 bg-surface p-4">
          <Text className="text-[16px] font-bold text-on-surface">{`Bienvenido a ${space.name}`}</Text>
          <Text className="mt-1 text-[14px] text-on-surface-variant">Únete a un canal o crea el primero, e invita a tu equipo.</Text>
          <View className="mt-3 flex-row gap-2">
            <Pressable testID="espacio-ver-canales" onPress={props.onChannels} className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-primary"><Hash size={16} color={colors['on-primary']} /><Text className="text-[14px] font-bold text-on-primary">Canales</Text></Pressable>
            <Pressable testID="espacio-invitar" onPress={props.onInvite} className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-outline/20"><UserPlus size={16} color={colors.primary} /><Text className="text-[14px] font-semibold text-on-surface">Invitar</Text></Pressable>
          </View>
        </View>
      ) : null}
      {ready && chats?.length === 0 && !query ? appsSection([]) : null}
      {ready ? <ClientsSection jwt={props.jwt} spaceId={space.id} live={clientSplit.live} query={query} archived={clientSplit.archived} archivedUnread={clientSplit.archivedUnread} folded={foldedClients} onToggle={() => setFoldedClients((before) => !before)} openChatId={props.openChatId} onOpen={onOpenChat} onArchived={() => setOpenArchivedClients(true)} /> : null}
      {openArchivedClients ? <ArchivedClientsScreen archived={clientSplit.archived} onClose={() => setOpenArchivedClients(false)} onOpen={(chat) => { setOpenArchivedClients(false); onOpenChat(chat); }} /> : null}
      <ShareInvitesCard jwt={props.jwt} space={space} onAnswered={() => void load()} />
      {ready && (chats?.length || query)
        ? sections.map((section) => section.key === 'apps' ? (
            appsSection(section.chats)
          ) : (
            <SectionCard key={section.key} section={section} folded={folded.has(section.key)} onToggle={() => toggle(section.key)} onNewDirect={props.onNewDirect} onChannels={props.onChannels}>
              {section.chats.map((chat) =>
                section.key === 'channels' || section.space ? (
                  <ChannelRow key={chat.id} chat={chat} nested={Boolean(section.space)} open={chat.id === props.openChatId} onOpen={() => props.onOpenChat(chat)} />
                ) : (
                  <FilaDeChat key={chat.id} chat={chat} titulo={title(chat)} miUserId={props.myUserId} marcado={selection.selected.has(chat.id)} enLinea={false} escribiendo={false} onTocar={tapRow} onMantener={selection.toggle} open={chat.id === props.openChatId} />
                )
              )}
            </SectionCard>
          ))
        : null}
      {split.archived > 0 ? (
        <Pressable testID="espacio-archivados" onPress={() => setOpenArchived((open) => !open)} className="min-h-[44px] flex-row items-center justify-center gap-2 self-center px-4">
          <Archive size={16} color={colors['on-surface-variant']} />
          <Text className="text-[13px] font-bold text-on-surface-variant">{openArchived ? 'Volver a los chats del espacio' : `Archivados (${split.archived})`}</Text>
        </Pressable>
      ) : null}
    </Animated.ScrollView>
  );
}

/**
 * The list under an open chat waits for the return. It redrew twice during the
 * opening animation, with the focus and with the open chat, and took the thread
 * from the chat being mounted (plan 1, F4). What arrives meanwhile stays in the
 * cache: `useCached` is held, and the first render after coming back shows it.
 */
export const CoverableSpaceChats = memo(
  function CoverableSpaceChats({ covered: _covered, ...props }: ComponentProps<typeof SpaceChatsScreen> & { covered: boolean }) {
    return <SpaceChatsScreen {...props} />;
  },
  (_previous, next) => next.covered
);

/** «Hilos» and «Menciones» as one card of two halves (One UI, 15/12). */
function ActivityCard(props: { activity: { threads: number; mentions: number }; onActivity: (tab: ActivityType) => void }) {
  return (
    <View className="mx-3 flex-row rounded-[26px] bg-surface p-1.5">
      <ActivityChip testID="chip-hilos" Icon={MessagesSquare} label="Hilos" count={props.activity.threads} onPress={() => props.onActivity('threads')} />
      <ActivityChip testID="chip-menciones" Icon={AtSign} label="Menciones" count={props.activity.mentions} onPress={() => props.onActivity('mentions')} />
    </View>
  );
}

/** A section of the space's list: its label row (fold, «+» for directs) and its rows in one card (One UI, 15/12). */
function SectionCard(props: { section: SpaceSectionOf<ChatSummary>; folded: boolean; onToggle: () => void; onNewDirect: () => void; onChannels: () => void; children: ReactNode }) {
  const colors = useColores();
  const { section } = props;
  return (
    <View testID={`seccion-${section.key}`} className={SECTION_CLASS}>
      <Pressable testID={`plegar-${section.key}`} onPress={props.onToggle} className={SECTION_HEADER_CLASS}>
        {section.space ? <SharedSectionTitle space={section.space} count={section.chats.length} /> : <Text className={`flex-1 ${SECTION_LABEL_CLASS}`}>{section.title}</Text>}
        {/* A space creates channels, not groups (pending 109, José 28/10): only direct messages have a «+» here. */}
        {section.key === 'directs' ? (
          <Pressable testID="nuevo-directs" onPress={props.onNewDirect} accessibilityLabel="Nuevo mensaje directo" hitSlop={8} className="mr-2 h-9 w-9 items-center justify-center">
            <Plus size={20} color={colors.primary} />
          </Pressable>
        ) : null}
        {props.folded ? <ChevronRight size={18} color={colors['on-surface-variant']} /> : <ChevronDown size={18} color={colors['on-surface-variant']} />}
      </Pressable>
      {props.folded ? null : (
        <View className={CARD_CLASS}>
          {props.children}
          {section.key === 'channels' ? (
            <Pressable testID="agregar-canal" onPress={props.onChannels} className="min-h-[50px] flex-row items-center gap-3 px-4">
              <Plus size={20} color={colors.primary} />
              <Text className="text-[15px] font-bold text-primary">Agregar canal</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

/** A channel's tile: # (or the lock) on a tone fixed by its name, from the people's palette (One UI, 15/12). */
const CHANNEL_TILE_DP = 44;
function ChannelTile(props: { name: string | null | undefined; isPrivate: boolean }) {
  const colors = useColores();
  const Icon = props.isPrivate ? Lock : Hash;
  return (
    <View testID="canal-mosaico" style={{ width: CHANNEL_TILE_DP, height: CHANNEL_TILE_DP }} className={`items-center justify-center rounded-[15px] ${AVATAR_TONE_CLASS[channelToneOf(props.name)]}`}>
      <Icon size={20} color={colors.primary} />
    </View>
  );
}

/**
 * A channel's row (design `s-03`, One UI 15/12): its tile, «name», the last
 * message, and its time, count or dot; bold with something new.
 * `nested`: inside a shared block, without the link mark the header already shows.
 */
function ChannelRow(props: { chat: ChatSummary; open: boolean; onOpen: () => void; nested?: boolean }) {
  const colors = useColores();
  const { chat } = props;
  const unread = chat.unread > 0;
  const linked = !props.nested && (chat.channel?.shared || chat.sharedFrom);
  const last = chat.lastMessage;
  const preview = last ? resolveChatPreview({ typing: false, lastBody: last.body, lastKind: last.kind, lastMime: last.mime, eliminado: Boolean(last.deletedAt), enHilo: last.hiloDe !== undefined }) : null;
  return (
    <Pressable testID={`canal-fila-${chat.id}`} onPress={props.onOpen} onPressIn={() => warmBeforeOpen(chat.id)} android_ripple={{ color: colors.outline }} className={`min-h-[66px] flex-row items-center gap-3 px-4 py-2.5 ${props.open ? 'bg-primary/10' : ''}`}>
      <ChannelTile name={chat.name} isPrivate={chat.channel?.visibility === 'private'} />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2">
          <Text numberOfLines={1} className={`min-w-0 flex-shrink text-[16px] text-on-surface ${unread ? 'font-bold' : 'font-semibold'}`}>{chat.name}</Text>
          {linked ? <Link2 size={14} color={colors['on-surface-variant']} accessibilityLabel="Compartido con otros espacios" /> : null}
          <View className="flex-1" />
          {last ? <Text className={`text-[12px] ${unread ? 'font-bold text-primary' : 'text-on-surface-variant'}`}>{formatChatTimestamp(last.at)}</Text> : null}
        </View>
        <View className="mt-0.5 flex-row items-center gap-2">
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[14px] text-on-surface-variant">
            {preview?.etiqueta ? <Text className="font-semibold text-primary">{`${preview.etiqueta}${preview.text ? ' ' : ''}`}</Text> : null}
            {preview?.text ?? ''}
          </Text>
          <PendingMarker chatId={chat.id} />
          {unread ? (
            <View className="h-[22px] min-w-[22px] items-center justify-center rounded-full bg-primary px-1.5"><Text className="text-[12px] font-bold text-on-primary">{chat.unread}</Text></View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/**
 * Only the waiting requests stay on top of the list, for the admins (José
 * 30/10: the «Espacio de trabajo» section only took room). The directory,
 * members and settings already live in the Directorio and Ajustes tabs.
 */
function PendingRequestsRow(props: { space: ClientWorkspace; onOpen: (link: WorkspaceLink) => void }) {
  const colors = useColores();
  const pending = canManageMembers(props.space.role) ? props.space.pendingRequests ?? 0 : 0;
  if (pending === 0) return null;
  return (
    <Pressable testID="espacio-requests" onPress={() => props.onOpen('requests')} className="mx-3 mb-3 min-h-[46px] flex-row items-center gap-3 rounded-[23px] bg-primary/10 px-4">
      <Inbox size={18} color={colors.primary} />
      <Text className="flex-1 text-[15px] font-bold text-on-surface">Solicitudes</Text>
      <Text className="h-6 min-w-[24px] rounded-full bg-primary px-1.5 text-center text-[12px] font-bold leading-6 text-on-primary">{String(pending)}</Text>
    </Pressable>
  );
}

/** One half of the «Hilos | Menciones» card: icon, label and what is new. */
function ActivityChip(props: { testID: string; Icon: typeof AtSign; label: string; count: number; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} onPress={props.onPress} android_ripple={{ color: colors.outline }} className="min-h-[46px] flex-1 flex-row items-center justify-center gap-2.5 rounded-[20px]">
      <props.Icon size={20} color={colors['on-surface']} />
      <Text className="text-[15px] font-bold text-on-surface">{props.label}</Text>
      {props.count > 0 ? <Text className="h-[22px] min-w-[22px] rounded-full bg-primary px-1.5 text-center text-[12px] font-extrabold leading-[22px] text-on-primary">{props.count}</Text> : null}
    </Pressable>
  );
}

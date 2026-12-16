import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View, type ListRenderItemInfo } from 'react-native';
import { Check, ChevronDown, ChevronUp, FolderOpen, MessagesSquare, Search, X } from 'lucide-react-native';
import { inboxFiguresOf, inboxRowsOf, inboxUnreadByView, nombreDeContacto, searchProspects, shownInboxOf, type CardPlace, type FoldPlace, type InboxFigure, type InboxFold, type InboxRow, type InboxView, type ProspectInbox, type ProspectView, type UndoToast } from '@lilachat/shared';
import type { ChatSummary } from '../../api/client';
import { FilaDeChat } from '../../chat/FilaDeChat';
import { agendaPorTelefono } from '../../contacts/agendaEnMemoria';
import { SECTION_LABEL_CLASS } from '../../ui/oneUi';
import { Segmentado } from '../../ui/Segmentado';
import { Sheet } from '../../ui/Sheet';
import { useColores } from '../../ui/tema';
import { EmptyNote, SkeletonRows, TextButton } from './daliParts';
import { ProspectBoard, UndoSnackbar, useInboxLayout, type BoardDesk } from './ProspectBoard';
import { ProspectRow } from './ProspectRow';
import { ProspectRowSheet } from './ProspectRowSheet';
import type { ProspectList } from './prospectsApi';

type Props = {
  list: ProspectList | null;
  failed: boolean;
  onRetry: () => void;
  onRefresh: () => void;
  /** The space's chats: only used here for each prospect's unread count (the Chats tab shows the rest). */
  chats: ChatSummary[] | null;
  myUserId: string;
  openChatId: string | null;
  service?: string;
  onService: (key: string | undefined) => void;
  now: Date;
  onOpenProspect: (prospect: ProspectView) => void;
  onOpenChat: (chat: ChatSummary) => void;
  onFollowUps: () => void;
  /** «No es cliente»: the row leaves the inbox, and the space's toast offers to undo it (José 16/12). */
  onNotClient: (prospect: ProspectView) => void;
  toast: UndoToast | null;
  onToast: (toast: UndoToast | null) => void;
  /** What the board's buttons need to change a prospect (IA link 346). */
  desk: BoardDesk;
};
type Row = InboxRow<ChatSummary>;
type Service = { key: string; name: string; count: number };
type RowContext = { unreadOf: ReadonlyMap<string, number>; openChatId: string | null; now: Date; myUserId: string; onOpenProspect: (prospect: ProspectView) => void; onOpenChat: (chat: ChatSummary) => void; onRetry: () => void; onToggle: (fold: InboxFold) => void; onHold: (prospect: ProspectView) => void; onNotClient: (prospect: ProspectView) => void };

const SIDE_ROOM = 12;
const LIST_BOTTOM_ROOM = 24;
/** The pull's spinner never spins longer than this: `onRefresh` does not say when it is done. */
const REFRESH_LIMIT_MS = 8000;
/** Screens of rows kept mounted around the visible one: a low-end phone does not hold the whole month (as the emoji panel). */
const LIST_WINDOW = 7;
const ICON = 20;
const SMALL_ICON = 18;
const CLOSED: Readonly<Record<InboxFold, boolean>> = { consults: false, team: false };
const LAYOUTS: readonly { key: 'list' | 'board'; etiqueta: string; testID: string }[] = [
  { key: 'list', etiqueta: 'Lista', testID: 'vista-dali-list' },
  { key: 'board', etiqueta: 'Tablero', testID: 'vista-dali-board' },
];
const NO_ROWS: Row[] = [];
const VIEWS: readonly { key: InboxView; etiqueta: string }[] = [
  { key: 'mine', etiqueta: 'Míos' },
  { key: 'unassigned', etiqueta: 'Sin asignar' },
  { key: 'all', etiqueta: 'Todos' },
];
const ALL_SERVICES = 'Todos los servicios';
const FOLD_TEST_ID: Record<InboxFold, string> = { consults: 'solo-consultas', team: 'chats-del-equipo' };
/** NativeWind only sees literal classes: a row inside an open fold continues its card, and the last one closes it. */
const FOLD_SLOT: Record<FoldPlace, string> = {
  none: 'mb-3',
  inside: 'bg-surface',
  last: 'mb-3 overflow-hidden rounded-b-[26px] bg-surface',
};
/** One UI (prototype out_o9/v5): a section's rows are one card; the first and the last round its corners. */
const CARD_SLOT: Record<CardPlace, string> = {
  only: 'mb-3 overflow-hidden rounded-[26px] bg-surface',
  first: 'overflow-hidden rounded-t-[26px] bg-surface',
  middle: 'bg-surface',
  last: 'mb-3 overflow-hidden rounded-b-[26px] bg-surface',
};
/** The inbox has no selection mode: holding a team chat does nothing (the space's own list archives and mutes). */
const NO_SELECTION = (_chatId: string): void => undefined;
/** Bandeja never folds team chats any more (promoted to the Chats tab, José 20/11): the fold stays empty. */
const NO_TEAM_CHATS: readonly ChatSummary[] = [];
const keyOf = (row: Row): string => row.key;

/**
 * The inbox of a Dali space on the APK, One UI (prototype out_o9/v5, `daliInbox()`): the search, the three figures
 * (late, due today, new), the three views, the service filter (José 16/11), the sections each in one card, and the
 * plain questions folded (the team's own chats live in the Chats tab, promoted there 20/11). One virtualized list: a
 * month can bring 150 prospects.
 */
export function DaliInbox(props: Props) {
  const colors = useColores();
  const { list, now } = props;
  const [chosen, setChosen] = useState<InboxView | null>(null);
  const [open, setOpen] = useState(CLOSED);
  const [query, setQuery] = useState('');
  const all = useMemo(() => list?.prospects ?? [], [list]);
  const prospects = useMemo(() => searchProspects(all, query), [all, query]);
  const me = list?.me ?? props.myUserId;
  const onToggle = useCallback((fold: InboxFold) => setOpen((before) => ({ ...before, [fold]: !before[fold] })), []);
  const [held, setHeld] = useState<ProspectView | null>(null);
  const context = useRowContext(props, me, onToggle, setHeld);
  // Unread first, then late, then the most recent (José 26/11).
  const { view, inbox } = useMemo(() => shownInboxOf(prospects, { me, chosen, service: props.service, unreadOf: (chatId) => context.unreadOf.get(chatId) ?? 0 }, now), [prospects, me, chosen, props.service, now, context.unreadOf]);
  const rows = useMemo(() => searchedRowsOf(inboxRowsOf({ list, failed: props.failed, inbox, teamChats: NO_TEAM_CHATS, open }), query), [list, props.failed, inbox, open, query]);
  const renderRow = useCallback(({ item: row }: ListRenderItemInfo<Row>) => <InboxRowView row={row} context={context} />, [context]);
  const refresh = usePullToRefresh(list, props.failed, props.onRefresh);
  const unreadByView = useMemo(() => inboxUnreadByView(prospects, (chatId) => context.unreadOf.get(chatId) ?? 0, { me, service: props.service }), [prospects, context.unreadOf, me, props.service]);
  const figures = useMemo(() => inboxFiguresOf(all, me, now), [all, me, now]);
  const [layout, setLayout] = useInboxLayout();
  const { onToast } = props;
  const closeToast = useCallback(() => onToast(null), [onToast]);
  const unreadCount = useCallback((chatId: string) => context.unreadOf.get(chatId) ?? 0, [context.unreadOf]);
  const board = layout === 'board' && list ? <ProspectBoard desk={props.desk} prospects={prospects} me={me} service={props.service} unreadOf={unreadCount} now={now} onOpen={props.onOpenProspect} onHold={setHeld} onToast={onToast} /> : null;
  const header = <InboxHeader list={list} figures={figures} query={query} onQuery={setQuery} layout={layout} onLayout={setLayout} view={view} inbox={inbox} unreadByView={unreadByView} onView={setChosen} service={props.service} onService={props.onService} onFollowUps={props.onFollowUps} />;
  return (
    <View className="flex-1">
    <FlatList
      testID="bandeja-dali"
      data={board ? NO_ROWS : rows}
      ListFooterComponent={board}
      keyExtractor={keyOf}
      renderItem={renderRow}
      extraData={context}
      windowSize={LIST_WINDOW}
      ListHeaderComponent={header}
      contentContainerStyle={{ paddingHorizontal: SIDE_ROOM, paddingBottom: LIST_BOTTOM_ROOM }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.start} colors={[colors.primary]} />}
    />
    <UndoSnackbar toast={props.toast} onClose={closeToast} />
    <ProspectRowSheet prospect={held} onNotClient={props.onNotClient} onClose={() => setHeld(null)} />
    </View>
  );
}

/** What every row needs from the inbox, in one stable object: the list redraws its rows only when it changes. */
function useRowContext(props: Props, me: string, onToggle: (fold: InboxFold) => void, onHold: (prospect: ProspectView) => void): RowContext {
  const { chats, openChatId, now, onOpenProspect, onOpenChat, onRetry, onNotClient } = props;
  const unreadOf = useMemo(() => new Map((chats ?? []).map((chat) => [chat.id, chat.unread])), [chats]);
  return useMemo(() => ({ unreadOf, openChatId, now, myUserId: me, onOpenProspect, onOpenChat, onRetry, onToggle, onHold, onNotClient }), [unreadOf, openChatId, now, me, onOpenProspect, onOpenChat, onRetry, onToggle, onHold, onNotClient]);
}

/** The pull's spinner turns while the list is read again: it stops when the list (or its failure) arrives. */
function usePullToRefresh(list: ProspectList | null, failed: boolean, onRefresh: () => void) {
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    setRefreshing(false);
  }, [list, failed]);
  useEffect(() => {
    if (!refreshing) return;
    const timer = setTimeout(() => setRefreshing(false), REFRESH_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [refreshing]);
  const start = useCallback(() => {
    setRefreshing(true);
    onRefresh();
  }, [onRefresh]);
  return { refreshing, start };
}

type HeaderProps = { list: ProspectList | null; figures: readonly InboxFigure[]; query: string; onQuery: (query: string) => void; layout: 'list' | 'board'; onLayout: (layout: 'list' | 'board') => void; view: InboxView; inbox: ProspectInbox; unreadByView: Record<InboxView, number>; onView: (view: InboxView) => void; service?: string; onService: (key: string | undefined) => void; onFollowUps: () => void };

/** A search with no match says so instead of «Nada en esta vista». */
function searchedRowsOf(rows: Row[], query: string): Row[] {
  if (!query.trim() || rows.length !== 1 || rows[0]?.kind !== 'empty') return rows;
  return [{ kind: 'empty', key: 'empty', title: 'Nadie con ese nombre, número o servicio.', hint: 'Prueba con «Todos» o con menos palabras.' }];
}

/** Over the rows (prototype out_o9/v5): the search, the three figures, the views and the service filter. */
function InboxHeader(props: HeaderProps) {
  const { inbox } = props;
  const views = VIEWS.map((one) => ({ ...one, testID: `vista-bandeja-${one.key}`, cuenta: inbox.counts[one.key], sinLeer: props.unreadByView[one.key] }));
  return (
    <View className="gap-3 pb-1 pt-1">
      <SearchBox value={props.query} onChange={props.onQuery} />
      {props.list ? <Figures figures={props.figures} onFollowUps={props.onFollowUps} /> : null}
      <Segmentado opciones={LAYOUTS} valor={props.layout} onCambiar={props.onLayout} />
      {props.layout === 'list' ? <Segmentado opciones={views} valor={props.view} onCambiar={props.onView} /> : null}
      <ServiceFilter testID="filtro-servicio" services={inbox.services} value={props.service} onChange={props.onService} />
    </View>
  );
}

/** «Buscar prospecto» (prototype `.card`, 46 dp, fully round): name, phone, service or what Dali understood. */
function SearchBox(props: { value: string; onChange: (value: string) => void }) {
  const colors = useColores();
  return (
    <View className="flex-row items-center gap-2.5 rounded-full bg-surface px-4">
      <Search size={ICON} color={colors['on-surface-variant']} />
      <TextInput
        testID="buscar-prospecto"
        value={props.value}
        onChangeText={props.onChange}
        placeholder="Buscar prospecto"
        placeholderTextColor={colors['on-surface-variant']}
        returnKeyType="search"
        className="min-h-[46px] min-w-0 flex-1 text-[15px] text-on-surface"
      />
      {props.value ? (
        <Pressable testID="limpiar-busqueda-prospecto" accessibilityLabel="Limpiar la búsqueda" onPress={() => props.onChange('')} className="h-11 w-11 items-center justify-center">
          <X size={16} color={colors['on-surface-variant']} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The three figures (prototype v6, IA link 346): a tile each with its label, the number and a chip that says what it
 * counts; a figure with follow-ups behind it opens «Seguimientos de hoy».
 */
function Figures(props: { figures: readonly InboxFigure[]; onFollowUps: () => void }) {
  const colors = useColores();
  return (
    <View testID="seguimientos-de-hoy" className="flex-row gap-2">
      {props.figures.map((figure) => {
        const late = figure.key === 'late' && figure.value > 0;
        return (
          <Pressable
            key={figure.key}
            testID={`cifra-${figure.key}`}
            accessible
            accessibilityRole={figure.opensFollowUps ? 'button' : 'text'}
            accessibilityLabel={`${figure.spoken}: ${figure.hint}`}
            disabled={!figure.opensFollowUps}
            onPress={props.onFollowUps}
            android_ripple={figure.opensFollowUps ? { color: colors.outline } : undefined}
            className="flex-1 overflow-hidden rounded-[22px] bg-surface p-3"
          >
            <Text className="text-[12px] font-bold text-on-surface-variant">{figure.label}</Text>
            <Text className={`text-[26px] font-extrabold ${late ? 'text-error' : 'text-on-surface'}`} style={{ fontVariant: ['tabular-nums'] }}>
              {String(figure.value)}
            </Text>
            {/* Its text lines up with the label: the padding hangs outside, so «seguimientos» fits whole in a narrow tile. */}
            <View className={`-mx-1.5 mt-1 self-start rounded-[10px] px-1.5 py-0.5 ${late ? 'bg-error/10' : 'bg-primary/10'}`}>
              <Text testID={`chip-${figure.key}`} className={`text-[11px] font-bold leading-[14px] ${late ? 'text-error' : 'text-primary'}`}>{figure.hint}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One row of the inbox, by kind: what each kind draws is decided in `inboxRowsOf`. */
function InboxRowView({ row, context }: { row: Row; context: RowContext }) {
  switch (row.kind) {
    case 'loading':
      return (
        <View className="mt-4">
          <SkeletonRows />
        </View>
      );
    case 'failed':
      return (
        <View className="mt-4">
          <EmptyNote title="No se pudo cargar la bandeja." action={<TextButton testID="reintentar-bandeja" onPress={context.onRetry}>Reintentar</TextButton>} />
        </View>
      );
    case 'empty':
      return (
        <View className="mt-4">
          <EmptyNote title={row.title}>{row.hint}</EmptyNote>
        </View>
      );
    case 'kicker':
      return (
        <View testID={`seccion-${row.section}`} className="min-h-[36px] justify-end px-2.5 pb-2">
          <Text className={SECTION_LABEL_CLASS}>{row.label}</Text>
        </View>
      );
    case 'fold':
      return <FoldHeader fold={row.fold} title={row.title} hint={row.hint} open={row.open} onToggle={context.onToggle} />;
    case 'prospect':
      return (
        <View className={row.card ? CARD_SLOT[row.card] : FOLD_SLOT[row.place]}>
          <ProspectRow prospect={row.prospect} unread={context.unreadOf.get(row.prospect.chatId)} selected={row.prospect.chatId === context.openChatId} now={context.now} divider={row.card === 'middle' || row.card === 'last' || row.place === 'inside' || row.place === 'last'} onOpen={context.onOpenProspect} onHold={context.onHold} onNotClient={context.onNotClient} />
        </View>
      );
    case 'chat':
      return (
        <View className={FOLD_SLOT[row.place]}>
          <TeamChatRow chat={row.chat} context={context} />
        </View>
      );
  }
}

/** A team chat as the space's list draws it, under the name the phone's contacts give it. */
function TeamChatRow({ chat, context }: { chat: ChatSummary; context: RowContext }) {
  const title = nombreDeContacto({ delServidor: chat.name, telefono: chat.phone, agenda: agendaPorTelefono() }) || 'Conversación';
  return <FilaDeChat chat={chat} titulo={title} miUserId={context.myUserId} marcado={false} enLinea={false} escribiendo={false} onTocar={context.onOpenChat} onMantener={NO_SELECTION} open={chat.id === context.openChatId} />;
}

/** «Solo consultas · 56» and «Chats del equipo · 3»: folded until tapped; open, the rows under it continue its card. */
function FoldHeader(props: { fold: InboxFold; title: string; hint: string; open: boolean; onToggle: (fold: InboxFold) => void }) {
  const colors = useColores();
  const Icon = props.fold === 'consults' ? FolderOpen : MessagesSquare;
  const Arrow = props.open ? ChevronUp : ChevronDown;
  return (
    <Pressable
      testID={FOLD_TEST_ID[props.fold]}
      accessibilityRole="button"
      accessibilityState={{ expanded: props.open }}
      onPress={() => props.onToggle(props.fold)}
      className={`mt-1 min-h-[64px] flex-row items-center gap-3 bg-surface px-4 py-3 ${props.open ? 'rounded-t-[26px]' : 'mb-3 rounded-[26px]'}`}
    >
      <View className="h-11 w-11 items-center justify-center rounded-full bg-primary/10">
        <Icon size={ICON} color={colors.primary} />
      </View>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[15px] font-bold text-on-surface">{props.title}</Text>
        <Text numberOfLines={2} className="text-[13px] text-on-surface-variant">{props.hint}</Text>
      </View>
      <Arrow size={SMALL_ICON} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

const serviceLabelOf = (service: Service): string => `${service.name} · ${service.count}`;

/**
 * The service filter (José 16/11), only once the space has two services: the chosen one in a field that opens a
 * sheet with «Todos los servicios» and each service with its count. The funnel uses the same with its own testID.
 */
export function ServiceFilter(props: { testID: string; services: readonly Service[]; value?: string; onChange: (key: string | undefined) => void }) {
  const colors = useColores();
  const [open, setOpen] = useState(false);
  if (props.services.length < 2 && !props.value) return null;
  const current = props.services.find((service) => service.key === props.value);
  const shown = current ? serviceLabelOf(current) : (props.value ?? ALL_SERVICES);
  const pick = (key: string | undefined) => {
    setOpen(false);
    props.onChange(key);
  };
  return (
    <>
      <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={`Servicio: ${shown}`} onPress={() => setOpen(true)} className="min-h-[44px] flex-row items-center gap-2 rounded-full bg-surface px-4">
        <Text className="text-[13px] text-on-surface-variant">Servicio</Text>
        <Text numberOfLines={1} className="min-w-0 flex-1 text-[14px] font-semibold text-on-surface">{shown}</Text>
        <ChevronDown size={SMALL_ICON} color={colors['on-surface-variant']} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} testID={`hoja-${props.testID}`} dragArea="handle" maxHeight="70%">
        <Text className="px-5 pb-2 text-[17px] font-bold text-on-surface">Servicio</Text>
        <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
          <ServiceOption testID={`${props.testID}-todos`} chosen={!props.value} onPress={() => pick(undefined)}>{ALL_SERVICES}</ServiceOption>
          {props.services.map((service) => (
            <ServiceOption key={service.key} testID={`${props.testID}-${service.key}`} chosen={service.key === props.value} onPress={() => pick(service.key)}>
              {serviceLabelOf(service)}
            </ServiceOption>
          ))}
        </ScrollView>
      </Sheet>
    </>
  );
}

function ServiceOption(props: { testID: string; chosen: boolean; onPress: () => void; children: ReactNode }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityState={{ selected: props.chosen }} onPress={props.onPress} android_ripple={{ color: colors.outline }} className="min-h-[52px] flex-row items-center gap-3 px-5">
      <Text numberOfLines={1} className={`min-w-0 flex-1 text-[15px] ${props.chosen ? 'font-semibold text-primary' : 'text-on-surface'}`}>{props.children}</Text>
      {props.chosen ? <Check size={SMALL_ICON} color={colors.primary} /> : null}
    </Pressable>
  );
}

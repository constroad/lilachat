import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, MessagesSquare } from 'lucide-react';
import { daliChatSections, daliTabUnread, dismissProspect, quietedChats, unreadFirst, type ClientWorkspace, type DaliTabUnread, type ProspectView, type UndoToast } from '@lilachat/shared';
import type { ChatAction } from '../../chat/menuDelChat';
import type { ChatSummary } from '../../chat/types';
import { rememberUnreadAtOpen } from '../../chat/unreadDividerView';
import { NewVersionBand } from '../../ui/NewVersionBand';
import { SpaceTitleMenu, type WorkspaceLink } from '../SpaceTitleMenu';
import { PendingRequestsRow } from '../PendingRequestsRow';
import { DaliChats } from './DaliChats';
import { DaliFunnel } from './DaliFunnel';
import { DaliInbox } from './DaliInbox';
import { DaliKnowledgeSheet } from './DaliKnowledgeSheet';
import { DaliPanel } from './DaliPanel';
import { DaliReview } from './DaliReview';
import { SheetInColumn, ShowSheetColumn } from './daliParts';
import { FollowUpsSheet } from './FollowUpsSheet';
import { ProspectBoard, UndoToastView, useInboxLayout } from './ProspectBoard';
import { ProspectSheet, type SheetProps } from './ProspectSheet';
import { readStored, ResizableAside } from './ResizableAside';
import { sendListing } from './sellerDesk';
import { useProspects } from './useProspects';
import { useBackCloses } from '../../pwa/useBackCloses';

export type DaliTab = 'inbox' | 'chats' | 'funnel' | 'panel' | 'review';
const TABS: { key: DaliTab; label: string }[] = [
  { key: 'inbox', label: 'Bandeja' },
  { key: 'chats', label: 'Chats' },
  { key: 'funnel', label: 'Embudo' },
  { key: 'panel', label: 'Panel' },
  { key: 'review', label: 'Revisión' },
];
const MINUTE_MS = 60_000;
/** The ficha takes the inbox's third column from this width; below, it opens from the strip. */
const SHEET_COLUMN_MIN_WIDTH = 1280;
const SHEET_KEY = 'dali-ficha';
const SHEET_WIDTH = { initial: 360, min: 300, max: 520 };
/** The tab of each space survives going to a conversation and back on a phone (the column unmounts). */
const lastTab = new Map<string, DaliTab>();

type Side = { kind: 'sheet'; prospect: ProspectView } | { kind: 'knowledge' } | { kind: 'followups' } | null;

type Props = {
  jwt: string;
  space: ClientWorkspace;
  yo: string;
  chats: ChatSummary[] | null;
  selectedChatId: string | null;
  onOpenChat: (chatId: string) => void;
  onChatAction: (chat: ChatSummary, action: ChatAction) => void;
  /** Desktop: the open conversation, already with its strip. A phone shows it full screen, outside this column. */
  conversation?: ReactNode;
  phone: boolean;
  width: number;
  onSwitch: () => void;
  onWorkspace: (link: WorkspaceLink) => void;
  elsewhere?: number;
  onNotice: (text: string) => void;
  /** Dismissing someone (or undoing it) changes what counts as unread: the space's chats are read again. */
  onChatsChanged: () => void;
};

/** Labels like «hace 6 min» move on without asking the server: a re-render a minute, no request. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * A Dali space (BOTS-API fase 2, José 16/11 «pierdo los tabs»): one header and ONE tab bar for the whole space —
 * Bandeja · Chats · Embudo · Panel · Revisión —, «Lo que Dali sabe» as a header button. On a computer Bandeja and
 * Chats are both master-detail (list, conversation, ficha only for Bandeja) and the other tabs open the ficha, the
 * follow-ups and what Dali knows in a side panel under the bar. On a phone each of those goes full screen with ←.
 * Chats (José 20/11, via Agentes): direct 1:1s — the team's own chats plus a prospect agentes marked
 * `listing: 'chat'` (not a sales lead). `isSalesProspect` is the only source of truth for that split.
 */
export function DaliSpace(given: Props) {
  const { space, phone } = given;
  const prospects = useProspects(given.jwt, space.id);
  // A dismissed person's unread does not move from Bandeja to Chats.
  const chats = useMemo(() => (given.chats ? [...quietedChats(given.chats, prospects.list?.prospects ?? [])] : given.chats), [given.chats, prospects.list]);
  const props = { ...given, chats };
  const [toast, setToast] = useState<UndoToast | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const notClient = (prospect: ProspectView) =>
    void dismissProspect(prospect, chats?.find((one) => one.id === prospect.chatId)?.lastSeq ?? 0, {
      save: async (one, listing) => {
        const outcome = await sendListing(props.jwt, space.id, one, listing);
        if (outcome.ok) props.onChatsChanged();
        return outcome;
      },
      show: prospects.replace,
      reload: prospects.reload,
      tell: props.onNotice,
      toast: setToast,
    });
  const now = useNow();
  const [tab, setTabState] = useState<DaliTab>(() => lastTab.get(space.id) ?? 'inbox');
  const [service, setService] = useState<string | undefined>();
  const [side, setSide] = useState<Side>(null);
  const setTab = (next: DaliTab) => {
    lastTab.set(space.id, next);
    setTabState(next);
    setSide(null);
  };
  const me = prospects.list?.me ?? props.yo;
  const list = prospects.list;
  const selectedProspect = useMemo(() => list?.prospects.find((one) => one.chatId === props.selectedChatId) ?? null, [list, props.selectedChatId]);
  // Unread first on the Chats tab (José 23/11: scrolling to guess which one is unread), never on Bandeja's own order.
  const chatSections = useMemo(() => {
    const sections = daliChatSections(props.chats ?? [], list?.prospects ?? []);
    return { directs: unreadFirst(sections.directs), whatsappGroups: unreadFirst(sections.whatsappGroups) };
  }, [props.chats, list]);
  const tabUnread = useMemo(() => daliTabUnread(props.chats ?? [], list?.prospects ?? []), [props.chats, list]);
  const openProspectChat = (prospect: ProspectView) => {
    setSide(null);
    if (tab !== 'inbox') setTab('inbox');
    props.onOpenChat(prospect.chatId);
  };
  const sheetProps = { jwt: props.jwt, spaceId: space.id, me, now, onChanged: prospects.replace, onStale: prospects.reload, onNotice: props.onNotice };
  const shared = { list, now, service, onService: setService, onOpenProspect: (prospect: ProspectView) => setSide({ kind: 'sheet', prospect }) };

  return (
    <div data-testid="espacio-dali" className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col bg-background">
      <DaliHeader {...props} tab={tab} unread={tabUnread} onTab={setTab} onKnowledge={() => setSide({ kind: 'knowledge' })} />
      <div className="relative flex min-h-0 flex-1">
        {tab === 'inbox' || tab === 'chats' ? (
          <InboxTab {...props} tab={tab} directChats={chatSections.directs} whatsappGroups={chatSections.whatsappGroups} prospects={prospects} me={me} now={now} service={service} onService={setService} selectedProspect={selectedProspect} sheetProps={sheetProps} onFollowUps={() => setSide({ kind: 'followups' })} onNotClient={notClient} onToast={setToast} />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === 'funnel' ? <DaliFunnel {...shared} phone={phone} /> : null}
            {tab === 'panel' ? <DaliPanel list={list} now={now} phone={phone} /> : null}
            {tab === 'review' ? <DaliReview jwt={props.jwt} spaceId={space.id} list={list} now={now} phone={phone} onOpenProspect={shared.onOpenProspect} onOpenChat={props.onOpenChat} onNotice={props.onNotice} /> : null}
          </div>
        )}
        {side ? (
          <SidePanel phone={phone} onClose={() => setSide(null)}>
            {side.kind === 'sheet' ? <ProspectSheet {...sheetProps} prospect={list?.prospects.find((one) => one.id === side.prospect.id) ?? side.prospect} phone={phone} onClose={() => setSide(null)} onOpenConversation={() => openProspectChat(side.prospect)} /> : null}
            {side.kind === 'knowledge' ? <DaliKnowledgeSheet jwt={props.jwt} spaceId={space.id} list={list} now={now} phone={phone} onClose={() => setSide(null)} onNotice={props.onNotice} /> : null}
            {side.kind === 'followups' ? <FollowUpsSheet {...sheetProps} list={list} phone={phone} onOpenProspect={openProspectChat} onNotClient={notClient} onClose={() => setSide(null)} /> : null}
          </SidePanel>
        ) : null}
        <UndoToastView toast={toast} onClose={closeToast} />
      </div>
    </div>
  );
}

type HeaderProps = Pick<Props, 'space' | 'phone' | 'onSwitch' | 'onWorkspace' | 'elsewhere'> & { tab: DaliTab; unread: DaliTabUnread; onTab: (tab: DaliTab) => void; onKnowledge: () => void };

/**
 * On a computer ONE row: the title, the tabs and «Lo que Dali sabe» (José 17/11: the title on one row and the tabs on
 * another left an empty band across the top, «un hueco feo»; the v3 capture had it too). On a phone the tabs go under
 * the title, across the whole width.
 */
export function DaliHeader(props: HeaderProps) {
  const title = <SpaceTitleMenu space={props.space} onOpen={props.onWorkspace} onSwitch={props.onSwitch} phone={props.phone} elsewhere={props.elsewhere} subtitle={props.phone ? '' : 'Prospectos de WhatsApp · Dali contesta primero'} />;
  const knowledge = (
    <button type="button" data-testid="lo-que-dali-sabe" aria-label="Lo que Dali sabe" onClick={props.onKnowledge} className="ml-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-outline/30 px-3 text-[13px] font-semibold hover:bg-background">
      <BookOpen size={18} />
      {props.phone ? null : 'Lo que Dali sabe'}
    </button>
  );
  // José 17/11: the space replaces the chat list, and with it the list's «Hay una versión nueva».
  const versionBand = <div className="pt-2 empty:hidden"><NewVersionBand /></div>;
  if (props.phone) {
    return (
      <header className="shrink-0 border-b border-outline/15 bg-surface">
        <div data-testid="fila-cabecera-dali" className="flex items-center gap-3 px-4 pt-3">{title}{knowledge}</div>
        <div className="flex flex-col pt-3 empty:hidden"><PendingRequestsRow space={props.space} onOpen={() => props.onWorkspace('requests')} /></div>
        <DaliTabs value={props.tab} unread={props.unread} onChange={props.onTab} phone />
        {versionBand}
      </header>
    );
  }
  return (
    <header className="shrink-0 border-b border-outline/15 bg-surface">
      <div data-testid="fila-cabecera-dali" className="flex h-16 items-center gap-5 px-4">
        <div className="min-w-0 max-w-[360px] shrink">{title}</div>
        <span aria-hidden className="h-8 w-px shrink-0 bg-outline/20" />
        <DaliTabs value={props.tab} unread={props.unread} onChange={props.onTab} />
        <PendingRequestsRow inline space={props.space} onOpen={() => props.onWorkspace('requests')} />
        {knowledge}
      </div>
      {versionBand}
    </header>
  );
}

const TAB_UNREAD: Partial<Record<DaliTab, keyof DaliTabUnread>> = { inbox: 'inbox', chats: 'chats' };

/** Bandeja · Embudo · Panel · Revisión: the open one underlined in the accent, on the header's bottom edge.
 *  A dot on Bandeja/Chats (José 20/11, via agentes) when either has something unread. */
function DaliTabs({ value, unread, onChange, phone }: { value: DaliTab; unread: DaliTabUnread; onChange: (tab: DaliTab) => void; phone?: boolean }) {
  return (
    <nav role="tablist" aria-label="Secciones de Dali" className={phone ? 'mt-2 flex px-2' : 'flex h-full shrink-0 items-stretch'}>
      {TABS.map((tab) => {
        const key = TAB_UNREAD[tab.key];
        const hasUnread = key !== undefined && unread[key] > 0;
        return (
          <button key={tab.key} type="button" role="tab" data-testid={`pestana-${tab.key}`} aria-selected={value === tab.key} onClick={() => onChange(tab.key)} className={`relative ${phone ? 'h-11 min-w-0 flex-1' : 'h-full'} border-b-2 px-3 text-[14px] font-semibold ${value === tab.key ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface'}`}>
            {tab.label}
            {hasUnread ? <span data-testid={`sin-leer-${tab.key}`} aria-label="Hay mensajes sin leer" className="absolute right-1 top-2 h-2 w-2 rounded-full bg-primary" /> : null}
          </button>
        );
      })}
    </nav>
  );
}

function InboxTab(props: Props & { tab: 'inbox' | 'chats'; directChats: ChatSummary[]; whatsappGroups: ChatSummary[]; prospects: ReturnType<typeof useProspects>; me: string; now: Date; service?: string; onService: (key: string | undefined) => void; selectedProspect: ProspectView | null; sheetProps: Omit<SheetProps, 'prospect'>; onFollowUps: () => void; onNotClient: (prospect: ProspectView) => void; onToast: (toast: UndoToast) => void }) {
  const [sheetFolded, setSheetFolded] = useState(() => readStored(SHEET_KEY, { width: SHEET_WIDTH.initial, folded: false }, SHEET_WIDTH.min, SHEET_WIDTH.max).folded);
  const [layout, setLayout] = useInboxLayout();
  const unreadById = useMemo(() => new Map((props.chats ?? []).map((chat) => [chat.id, chat.unread])), [props.chats]);
  const unreadOf = useCallback((chatId: string) => unreadById.get(chatId) ?? 0, [unreadById]);
  // IA link 346: on a computer opening a card goes back to the list, where its conversation opens beside it.
  const openFromBoard = (prospect: ProspectView) => {
    rememberUnreadAtOpen(prospect.chatId, unreadOf(prospect.chatId));
    if (!props.phone) setLayout('list');
    props.onOpenChat(prospect.chatId);
  };
  const board = (shown: readonly ProspectView[], wide?: boolean) => (
    <ProspectBoard jwt={props.jwt} spaceId={props.space.id} prospects={shown} me={props.me} service={props.service} unreadOf={unreadOf} now={props.now} wide={wide} onOpen={openFromBoard} onChanged={props.prospects.replace} onStale={props.prospects.reload} onToast={props.onToast} />
  );
  const aside =
    props.tab === 'chats' ? (
      <DaliChats directs={props.directChats} whatsappGroups={props.whatsappGroups} yo={props.yo} selectedChatId={props.selectedChatId} onOpenChat={(chat) => props.onOpenChat(chat.id)} onChatAction={props.onChatAction} />
    ) : (
      <DaliInbox
        list={props.prospects.list}
        failed={props.prospects.failed}
        onRetry={props.prospects.reload}
        chats={props.chats}
        yo={props.yo}
        selectedChatId={props.selectedChatId}
        service={props.service}
        onService={props.onService}
        now={props.now}
        phone={props.phone}
        onOpenProspect={(prospect) => {
          rememberUnreadAtOpen(prospect.chatId, unreadOf(prospect.chatId));
          props.onOpenChat(prospect.chatId);
        }}
        onOpenChat={(chat) => props.onOpenChat(chat.id)}
        onChatAction={props.onChatAction}
        onFollowUps={props.onFollowUps}
        onNotClient={props.onNotClient}
        layout={layout}
        onLayout={setLayout}
        board={props.phone ? (shown) => board(shown) : undefined}
      />
    );
  if (props.phone) return <div className="min-h-0 flex-1 overflow-y-auto">{aside}</div>;
  const sheetInColumn = props.tab === 'inbox' && props.width >= SHEET_COLUMN_MIN_WIDTH && props.selectedProspect !== null;
  // dp-01a with the ficha in view; folded, the header takes its parts (dp-01b) and «Ficha» unfolds it.
  const unfoldSheet = sheetInColumn && sheetFolded ? () => setSheetFolded(false) : null;
  return (
    <>
      <ResizableAside storageKey={`dali-lista-${props.tab}`} side="left" defaultWidth={380} minWidth={280} maxWidth={560} label="Mostrar la lista" testId="columna-lista" className="bg-list">{aside}</ResizableAside>
      <div className="flex min-w-0 flex-1">
        <ShowSheetColumn.Provider value={unfoldSheet}>
          {props.tab === 'inbox' && layout === 'board' ? (
            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto pt-3">{board(props.prospects.list?.prospects ?? [], true)}</div>
          ) : (
            <SheetInColumn.Provider value={sheetInColumn && !sheetFolded}>{props.conversation ?? <PickOne />}</SheetInColumn.Provider>
          )}
        </ShowSheetColumn.Provider>
      </div>
      {sheetInColumn && props.selectedProspect ? (
        <ResizableAside storageKey={SHEET_KEY} side="right" defaultWidth={SHEET_WIDTH.initial} minWidth={SHEET_WIDTH.min} maxWidth={SHEET_WIDTH.max} label="Mostrar la ficha" testId="columna-ficha" folded={sheetFolded} onFolded={setSheetFolded}>
          <ProspectSheet {...props.sheetProps} prospect={props.selectedProspect} resultInHeader />
        </ResizableAside>
      ) : null}
    </>
  );
}

function PickOne() {
  return (
    <div className="grid min-w-0 flex-1 place-items-center px-6 text-center">
      <div>
        <MessagesSquare size={32} className="mx-auto text-on-surface-variant" />
        <p className="mt-2 text-sm font-semibold">Elige un prospecto</p>
        <p className="text-[13px] text-on-surface-variant">Su conversación y su ficha se abren aquí.</p>
      </div>
    </div>
  );
}

/** Under the tab bar on a computer (the content dimmed behind); full screen on a phone. */
function SidePanel({ phone, onClose, children }: { phone: boolean; onClose: () => void; children: ReactNode }) {
  useBackCloses(true, onClose);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (phone) return createPortal(<div data-testid="panel-lateral-dali" className="fixed inset-0 z-30 flex flex-col bg-background">{children}</div>, document.body);
  return (
    <div className="absolute inset-0 z-20 flex justify-end bg-black/30" onClick={onClose}>
      <div data-testid="panel-lateral-dali" className="flex h-full w-full max-w-[440px] flex-col bg-background shadow-2xl" onClick={(event) => event.stopPropagation()}>{children}</div>
    </div>
  );
}

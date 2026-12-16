import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BookOpen } from 'lucide-react-native';
import { daliChatSections, daliTabUnread, dismissProspect, quietedChats, unreadFirst, type ClientWorkspace, type DaliTabUnread, type ProspectView, type UndoToast } from '@lilachat/shared';
import type { ChatSummary } from '../../api/client';
import { openChatNow } from '../../chat/openChatNow';
import { useColores } from '../../ui/tema';
import { useAlVolver } from '../../ui/useAlVolver';
import { useDisposicion } from '../../ui/useDisposicion';
import { fetchSpaceChats, spaceChatsCache, useCached } from '../spaceCache';
import { PendingRequestsRow } from '../PendingRequestsRow';
import { findSpaceChat } from '../spacesApi';
import { useSpaceChatsLive } from '../useSpaceChatsLive';
import { DaliChats } from './DaliChats';
import { DaliFunnel } from './DaliFunnel';
import { DaliInbox } from './DaliInbox';
import { DaliKnowledgeScreen } from './DaliKnowledgeScreen';
import { DaliPanel } from './DaliPanel';
import { DaliReview } from './DaliReview';
import { EmptyNote, notify, TextButton, useNow } from './daliParts';
import { FollowUpsScreen } from './FollowUpsScreen';
import { ProspectSheetScreen } from './ProspectSheetScreen';
import { sendListing } from './sellerDesk';
import { useProspects, type Prospects } from './useProspects';

export type DaliTab = 'inbox' | 'chats' | 'funnel' | 'panel' | 'review';
const TABS: { key: DaliTab; label: string }[] = [
  { key: 'inbox', label: 'Bandeja' },
  { key: 'chats', label: 'Chats' },
  { key: 'funnel', label: 'Embudo' },
  { key: 'panel', label: 'Panel' },
  { key: 'review', label: 'Revisión' },
];
/** The tab of each space survives opening a conversation and coming back. */
const lastTab = new Map<string, DaliTab>();

type Overlay = { kind: 'sheet'; prospect: ProspectView } | { kind: 'knowledge' } | { kind: 'followups' } | null;

type Props = { space: ClientWorkspace; jwt: string; myUserId: string; active: boolean; openChatId: string | null; onOpenChat: (chat: ChatSummary) => void; onRequests: () => void };

/** «Lo que Dali sabe» lives in the shell's header (dl-01 v3): the button only knocks; the space opens the screen. */
const knowledgeKnocks = new Set<(spaceId: string) => void>();

export function DaliKnowledgeButton({ spaceId }: { spaceId: string }) {
  const colors = useColores();
  return (
    <Pressable testID="lo-que-dali-sabe" accessibilityRole="button" accessibilityLabel="Lo que Dali sabe" onPress={() => knowledgeKnocks.forEach((knock) => knock(spaceId))} className="h-11 w-11 items-center justify-center">
      <BookOpen size={22} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

function useKnowledgeKnock(spaceId: string, open: () => void): void {
  useEffect(() => {
    const knock = (target: string) => {
      if (target === spaceId) open();
    };
    knowledgeKnocks.add(knock);
    return () => {
      knowledgeKnocks.delete(knock);
    };
  }, [spaceId, open]);
}

/**
 * Which tab a notice tap opens, for a space already mounted (José 20/11, via agentes): same pattern as «Lo que
 * Dali sabe» above. `setDaliTab` also updates `lastTab`, so a space not yet mounted opens on it too.
 */
const tabKnocks = new Set<(spaceId: string, tab: DaliTab) => void>();

export function setDaliTab(spaceId: string, tab: DaliTab): void {
  lastTab.set(spaceId, tab);
  tabKnocks.forEach((knock) => knock(spaceId, tab));
}

function useTabKnock(spaceId: string, onTab: (tab: DaliTab) => void): void {
  useEffect(() => {
    const knock = (target: string, tab: DaliTab) => {
      if (target === spaceId) onTab(tab);
    };
    tabKnocks.add(knock);
    return () => {
      tabKnocks.delete(knock);
    };
  }, [spaceId, onTab]);
}

/**
 * The space's chats (each prospect's unread, and the team's own chats shown in the Chats tab): the same cache
 * and live events as the space's list, which a Dali space shows instead.
 */
function useSpaceChats(jwt: string, spaceId: string, myUserId: string, active: boolean) {
  const key = `${spaceId}:chats`;
  const { dosPaneles } = useDisposicion();
  const page = useCached(spaceChatsCache, key, fetchSpaceChats(jwt, spaceId), true, () => openChatNow() !== null && !dosPaneles);
  const load = useCallback(async () => {
    await spaceChatsCache.revalidate(key, fetchSpaceChats(jwt, spaceId), { force: true });
  }, [key, jwt, spaceId]);
  const { refresh } = page;
  useAlVolver(active, () => refresh());
  useSpaceChatsLive(key, myUserId, load);
  return { chats: page.value?.chats ?? null, load };
}

/**
 * A Dali space on the APK (BOTS-API fase 2, prototype v3): the shell keeps its header and bottom bar, and the Chats
 * tab becomes ONE tab bar — Bandeja · Chats · Embudo · Panel · Revisión. A prospect's row opens its conversation
 * (dl-02); the ficha, the follow-ups and what Dali knows open full screen with ←. Chats (José 20/11, via Agentes):
 * direct 1:1s — the team's own chats plus a prospect agentes marked `listing: 'chat'` (not a sales lead).
 * `setDaliTab` (exported, used by `useAbrirDesdeAviso.ts`): a notice tap puts the right tab up BEFORE this
 * component is even mounted, the same pattern as `DaliKnowledgeButton`'s knock above.
 */
export function DaliSpace(props: Props) {
  const { space, jwt } = props;
  const prospects = useProspects(jwt, space.id);
  const now = useNow(props.active);
  const [tab, setTabState] = useState<DaliTab>(() => lastTab.get(space.id) ?? 'inbox');
  const [service, setService] = useState<string | undefined>();
  const [overlay, setOverlay] = useState<Overlay>(null);
  const { chats: allChats, load } = useSpaceChats(jwt, space.id, props.myUserId, props.active);
  // A dismissed person's unread does not move from Bandeja to Chats.
  const chats = useMemo(() => (allChats ? [...quietedChats(allChats, prospects.list?.prospects ?? [])] : allChats), [allChats, prospects.list]);
  const { toast, setToast, notClient } = useNotClient({ jwt, spaceId: space.id, chats, prospects, onChatsChanged: load });
  const close = useCallback(() => setOverlay(null), []);
  useKnowledgeKnock(space.id, useCallback(() => setOverlay({ kind: 'knowledge' }), []));
  const setTab = (next: DaliTab) => {
    lastTab.set(space.id, next);
    setTabState(next);
  };
  useTabKnock(space.id, useCallback((next) => setTabState(next), []));
  const me = prospects.list?.me ?? props.myUserId;
  const list = prospects.list;
  // Unread first on the Chats tab (José 23/11: scrolling to guess which one is unread), never on Bandeja's own order.
  const chatSections = useMemo(() => {
    const sections = daliChatSections(chats ?? [], list?.prospects ?? []);
    return { directs: unreadFirst(sections.directs), whatsappGroups: unreadFirst(sections.whatsappGroups) };
  }, [chats, list]);
  const tabUnread = useMemo(() => daliTabUnread(chats ?? [], list?.prospects ?? []), [chats, list]);
  const openConversation = async (prospect: ProspectView) => {
    setOverlay(null);
    const chat = chats?.find((one) => one.id === prospect.chatId) ?? (await findSpaceChat(jwt, space.id, prospect.chatId));
    if (chat) props.onOpenChat(chat);
  };
  const openSheet = (prospect: ProspectView) => setOverlay({ kind: 'sheet', prospect });
  const desk = { jwt, spaceId: space.id, me, now, onChanged: prospects.replace, onStale: prospects.reload };
  const shown = overlay?.kind === 'sheet' ? (list?.prospects.find((one) => one.id === overlay.prospect.id) ?? overlay.prospect) : null;

  return (
    <View testID="espacio-dali" className="flex-1 bg-background">
      <PendingRequestsRow space={space} onOpen={props.onRequests} />
      <DaliTabs value={tab} unread={tabUnread} onChange={setTab} />
      {tab === 'inbox' ? (
        <DaliInbox
          list={list}
          failed={prospects.failed}
          onRetry={prospects.reload}
          onRefresh={() => {
            prospects.reload();
            void load();
          }}
          chats={chats}
          myUserId={me}
          openChatId={props.openChatId}
          service={service}
          onService={setService}
          now={now}
          onOpenProspect={(prospect) => void openConversation(prospect)}
          onOpenChat={props.onOpenChat}
          onFollowUps={() => setOverlay({ kind: 'followups' })}
          onNotClient={notClient}
          toast={overlay ? null : toast}
          onToast={setToast}
          desk={desk}
        />
      ) : tab === 'chats' ? (
        <DaliChats directs={chatSections.directs} whatsappGroups={chatSections.whatsappGroups} myUserId={me} openChatId={props.openChatId} onOpenChat={props.onOpenChat} />
      ) : (
        <BoardTab tab={tab} prospects={prospects} now={now} service={service} onService={setService} onOpenProspect={openSheet} jwt={jwt} spaceId={space.id} onOpenChatId={(chatId) => void findSpaceChat(jwt, space.id, chatId).then((chat) => chat && props.onOpenChat(chat))} />
      )}
      <ProspectSheetScreen {...desk} visible={shown !== null} prospect={shown} onClose={close} onOpenConversation={(prospect) => void openConversation(prospect)} />
      <FollowUpsScreen {...desk} visible={overlay?.kind === 'followups'} list={list} onClose={close} onOpenProspect={(prospect) => void openConversation(prospect)} onNotClient={notClient} toast={toast} onToast={setToast} />
      <DaliKnowledgeScreen jwt={jwt} spaceId={space.id} visible={overlay?.kind === 'knowledge'} list={list} now={now} onClose={close} />
    </View>
  );
}

/** «No es cliente» and its «Deshacer», the same from a row, a board's card or a follow-up (José 16/12). */
function useNotClient(params: { jwt: string; spaceId: string; chats: ChatSummary[] | null; prospects: Prospects; onChatsChanged: () => Promise<void> }) {
  const [toast, setToast] = useState<UndoToast | null>(null);
  const latest = useRef(params);
  latest.current = params;
  const notClient = useCallback((prospect: ProspectView) => {
    const { jwt, spaceId, chats, prospects, onChatsChanged } = latest.current;
    void dismissProspect(prospect, chats?.find((one) => one.id === prospect.chatId)?.lastSeq ?? 0, {
      save: async (one, listing) => {
        const outcome = await sendListing(jwt, spaceId, one, listing);
        // What counts as unread changed: the switcher's badges come from the space's chats.
        if (outcome.ok) void onChatsChanged();
        return outcome;
      },
      show: prospects.replace,
      reload: prospects.reload,
      tell: notify,
      toast: setToast,
    });
  }, []);
  return { toast, setToast, notClient };
}

type BoardProps = {
  tab: Exclude<DaliTab, 'inbox' | 'chats'>;
  prospects: Prospects;
  now: Date;
  service?: string;
  onService: (key: string | undefined) => void;
  onOpenProspect: (prospect: ProspectView) => void;
  jwt: string;
  spaceId: string;
  onOpenChatId: (chatId: string) => void;
};

/** Embudo, Panel and Revisión: when the first reading failed they say so instead of a skeleton that never ends. */
function BoardTab(props: BoardProps) {
  const { list, failed, reload } = props.prospects;
  if (!list && failed) return <LoadFailed onRetry={reload} />;
  if (props.tab === 'funnel') return <DaliFunnel list={list} now={props.now} service={props.service} onService={props.onService} onOpenProspect={props.onOpenProspect} />;
  if (props.tab === 'panel') return <DaliPanel list={list} now={props.now} />;
  return <DaliReview jwt={props.jwt} spaceId={props.spaceId} list={list} now={props.now} onOpenProspect={props.onOpenProspect} onOpenChat={props.onOpenChatId} />;
}

/** The first reading failed: the funnel, the panel and the review say so instead of a skeleton that never ends. */
function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <View className="p-4">
      <EmptyNote title="No se pudieron cargar los prospectos." action={<TextButton testID="reintentar-prospectos" onPress={onRetry}>Reintentar</TextButton>} />
    </View>
  );
}

const TAB_UNREAD: Partial<Record<DaliTab, keyof DaliTabUnread>> = { inbox: 'inbox', chats: 'chats' };

/**
 * Under the shell's header, the space's own tabs (dl-01 v3): the active one underlined in the accent.
 * A dot on Bandeja/Chats (José 20/11, via agentes) when either has something unread.
 */
function DaliTabs({ value, unread, onChange }: { value: DaliTab; unread: DaliTabUnread; onChange: (tab: DaliTab) => void }) {
  return (
    <View accessibilityRole="tablist" className="flex-row border-b border-outline/15 bg-surface">
      {TABS.map((tab) => {
        const active = tab.key === value;
        const unreadKey = TAB_UNREAD[tab.key];
        const hasUnread = unreadKey !== undefined && unread[unreadKey] > 0;
        return (
          <Pressable
            key={tab.key}
            testID={`pestana-${tab.key}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(tab.key)}
            className={`min-h-[48px] flex-1 flex-row items-center justify-center gap-1.5 border-b-2 ${active ? 'border-primary' : 'border-transparent'}`}
          >
            <Text numberOfLines={1} className={`text-[15px] ${active ? 'font-bold text-primary' : 'font-medium text-on-surface-variant'}`}>
              {tab.label}
            </Text>
            {hasUnread ? <View testID={`sin-leer-${tab.key}`} accessibilityLabel="Hay mensajes sin leer" className="h-2 w-2 rounded-full bg-primary" /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The space under an open chat waits for the return, like the space's list (plan 1, F4): what arrives meanwhile
 * stays in the cache and the first render after coming back shows it.
 */
export const CoverableDaliSpace = memo(
  function CoverableDaliSpace({ covered: _covered, ...props }: Props & { covered: boolean }) {
    return <DaliSpace {...props} />;
  },
  (_previous, next) => next.covered
);

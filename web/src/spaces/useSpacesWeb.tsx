import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRetryWhileFailed } from '../sync/firstLoadRetry';
import { applyLiveChatEvent, canManageMembers, marcarLeido, newlyAddedSpaces, railSpaces, welcomeGate, withLiveUnread, type ActivityType, type ClientChannel, type ClientWorkspace, type ClientWorkspaceMember, type DirectoryApp } from '@lilachat/shared';
import { api } from '../api';
import type { ChatMessage, ChatSummary } from '../chat/types';
import { forgetMySpaces, keepLiveUnread, setCurrentSpaceId, useCurrentSpaceId, useMySpaces } from './currentSpace';
import { chatOfChannel, createSpaceChat, spaceActivity, spaceChats } from './spacesApi';
import { markSpacesSeen, readSeenSpaces } from './seenSpaces';
import { ACTIVITY_READ_EVENT, chatChangedElsewhere, fetchSpaceChats, forgetAllSpaces, forgetSpace, isSpaceChat, membersChanged, prefetchSpace, rememberMyRead, setSpaceCacheDisk, spaceChatsCache, useCached } from './spaceCache';
import type { BaseLocal } from '../local/baseLocal';
import { memberName } from './memberWeb';
import { openedChat } from './openedChat';
import { SpacesLayer, type SpaceDialog } from './SpacesLayer';
import type { WorkspaceLink } from './SpaceChatList';
import { peekPendingJoin, takePendingJoin } from './pendingJoin';
import { clearRequestsNotice, peekPendingRequests, takePendingRequests } from './pendingRequests';
import { markWelcomeSeen, readWelcomeSeen } from './welcomeSeen';
import { WelcomePane } from './WelcomePane';
import { peekPendingAppReturn, takePendingAppReturn } from './apps/pendingAppReturn';
import { useSpaceApps } from './apps/useSpaceApps';
import { AppDirectory } from './apps/AppDirectory';

/** What a socket event of a space chat says (22/10). */
export type SpaceChatEvent = { type: 'message'; chatId: string; message: ChatMessage } | { type: 'receipt'; chatId: string; userId?: string; readSeq?: number } | { type: 'deleted'; chatId: string; seq: number } | { type: 'changed'; chatId: string };
const NO_ACTIVITY = { mentions: 0, threads: 0 };

/** Several messages in a row reload the space's list once. */
const RELOAD_DELAY_MS = 600;
/** The rail's unread counts ask again a little later: one burst, one request. */
const RAIL_RELOAD_DELAY_MS = 2000;

/** One reload for a burst of calls. */
function useDebounced(run: () => void, delayMs: number) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => runRef.current(), delayMs);
  }, [delayMs]);
}

/**
 * The company spaces on the web (E1/E2): which one is open (remembered in
 * this browser), its chats, and its dialogs (`SpacesLayer`): switcher, join,
 * create, invite, channels, directory and profiles, members and requests,
 * settings, a 1:1 or a group inside, «te agregaron» and «ya no tienes acceso».
 * Socket events of chats outside the personal list reload the space's list
 * and the rail's counts.
 */
export function useSpacesWeb(params: { jwt: string; myUserId: string; /** The session's local base: the spaces' screens keep what they saw there (22/10). */ base?: BaseLocal | null; me: { name?: string | null; phone: string }; personalUnread: number; /** `null` while the personal list loads (the welcome waits for it). */ personalChats?: number | null; online: ReadonlySet<string>; selectedChatId: string | null; onOpenChat: (chatId: string) => void; onOpenMessage: (chatId: string, seq: number) => void; onPersonalChat: (chatId: string) => void }) {
  const { jwt, myUserId, onOpenChat, onPersonalChat } = params;
  const currentId = useCurrentSpaceId();
  const { spaces, reload } = useMySpaces(jwt, myUserId);
  const [dialog, setDialog] = useState<SpaceDialog>(null);
  /** A join link opened on the web (pending 47): «Unirme» opens with its code, once. */
  // Read pure, removed in the effect: StrictMode runs an initializer twice and a «take» there would lose it.
  const [joinCode, setJoinCode] = useState(peekPendingJoin);
  // «¿Cómo vas a usar Lilachat?» (e-01, pending 5): once, only for a new account; a join link shows inside it.
  const [welcomeSeen, setWelcomeSeen] = useState(readWelcomeSeen);
  // Without the personal count (a screen that does not pass it) there is no welcome.
  const firstWelcome = params.personalChats === undefined ? 'skip' : welcomeGate({ seen: welcomeSeen, spaces, personalChats: params.personalChats });
  useEffect(() => {
    if (firstWelcome !== 'skip' || welcomeSeen) return;
    markWelcomeSeen();
    setWelcomeSeen(true);
  }, [firstWelcome, welcomeSeen]);
  useEffect(() => {
    if (!joinCode || firstWelcome !== 'skip') return;
    takePendingJoin();
    setDialog((open) => open ?? 'join');
  }, [joinCode, firstWelcome]);
  const leaveWelcome = (next: SpaceDialog) => {
    markWelcomeSeen();
    setWelcomeSeen(true);
    if (next) return setDialog(next);
    takePendingJoin();
    setJoinCode(null);
  };
  const [inviting, setInviting] = useState<ClientWorkspace | null>(null);
  const [profile, setProfile] = useState<ClientWorkspaceMember | null>(null);
  const [removed, setRemoved] = useState<ClientWorkspace | null>(null);
  const [seen, setSeen] = useState<string[] | null>(readSeenSpaces);
  /** A chat just joined or created, until the list brings it. */
  const [justOpened, setJustOpened] = useState<ChatSummary | null>(null);
  const [activityTab, setActivityTab] = useState<ActivityType | null>(null);
  const current = spaces?.find((space) => space.id === currentId && space.status === 'active') ?? null;
  const spaceId = current?.id ?? null;

  // A space I left, or where access was removed: back to personal, saying why when it was removed.
  useEffect(() => {
    if (!spaces || !currentId || current) return;
    const lost = spaces.find((space) => space.id === currentId && space.status === 'deactivated');
    if (lost) setRemoved(lost);
    setCurrentSpaceId(null);
  }, [spaces, currentId, current]);
  // The spaces' screens keep what they saw in this person's base; another person starts empty (22/10).
  useEffect(() => {
    setSpaceCacheDisk(params.base ?? null);
    return () => setSpaceCacheDisk(null);
  }, [params.base]);
  // Forgotten only when the PERSON changes: the same person's base swapped for one in memory (a stuck IndexedDB)
  // emptied every space screen, which asked again only on a pull (José 17/12).
  const baseName = params.base?.name ?? null;
  useEffect(
    () => () => {
      forgetAllSpaces();
      forgetMySpaces();
    },
    [baseName]
  );
  // Entering a space: its directory, mentions and channels are on their way before anyone clicks.
  useEffect(() => {
    if (spaceId) prefetchSpace(jwt, spaceId);
  }, [jwt, spaceId]);
  // A space I am no longer active in leaves nothing behind: not its directory, not its channels.
  const activeIds = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!spaces) return;
    const now = new Set(spaces.filter((space) => space.status === 'active').map((space) => space.id));
    for (const id of activeIds.current) if (!now.has(id)) forgetSpace(id);
    activeIds.current = now;
  }, [spaces]);
  // The first list in this browser seeds what was already seen: only spaces added from now on are greeted.
  useEffect(() => {
    if (spaces && seen === null) setSeen(markSpacesSeen(spaces.map((space) => space.id)));
  }, [spaces, seen]);
  const welcome = spaces && seen ? (newlyAddedSpaces(spaces, seen)[0] ?? null) : null;

  // The space's list (and its chips) paints at once from what was seen and refreshes behind (22/10).
  // `jwt` is '' until the session renews on a reload: asking then is a 401 that nothing retries (25/10).
  const page = useCached(spaceChatsCache, spaceId ? `${spaceId}:chats` : null, fetchSpaceChats(jwt, spaceId ?? ''), Boolean(jwt));
  const chats = page.value?.chats ?? null;
  const activity = page.value?.activity ?? NO_ACTIVITY;
  const failed = !page.value && Boolean(page.error);
  const loadChats = page.refresh;
  useRetryWhileFailed(failed, loadChats);

  const reloadChatsSoon = useDebounced(() => loadChats(), RELOAD_DELAY_MS);
  // A thread read here (opened, or a reply seen while open) changes the «Hilos» chip (José 19/11).
  useEffect(() => {
    window.addEventListener(ACTIVITY_READ_EVENT, reloadChatsSoon);
    return () => window.removeEventListener(ACTIVITY_READ_EVENT, reloadChatsSoon);
  }, [reloadChatsSoon]);
  const reloadRailSoon = useDebounced(() => void reload(), RAIL_RELOAD_DELAY_MS);
  /**
   * A socket event of a chat outside the personal list (22/10: applied in place,
   * no longer a reload of the list, the chips and the rail per event). A message
   * in this space's list changes its row; one of another space moves the rail's
   * count; an unknown chat or a changed one is asked for.
   */
  const onChatEvent = useCallback((event: SpaceChatEvent) => {
    if (event.type === 'receipt' && event.userId === myUserId) rememberMyRead(event.chatId, event.readSeq);
    const key = spaceId ? `${spaceId}:chats` : null;
    const inList = Boolean(key && spaceChatsCache.get(key).value?.chats.some((chat) => chat.id === event.chatId));
    // A shared channel lists in several spaces: the others are asked again when shown.
    if (event.type === 'changed') chatChangedElsewhere((spaces ?? []).map((space) => space.id).filter((id) => id !== spaceId));
    if (!inList) {
      // A delete changes no count: a chat not shown has nothing to redraw.
      if (event.type === 'deleted') return;
      if (spaceId && !isSpaceChat(event.chatId)) reloadChatsSoon();
      reloadRailSoon();
      return;
    }
    if (event.type === 'changed') return reloadChatsSoon();
    spaceChatsCache.patch(key!, (current) => {
      const changed = applyLiveChatEvent(current.chats, event, { me: myUserId, openChatId: params.selectedChatId, now: new Date().toISOString() });
      return changed !== current.chats ? { ...current, chats: changed } : current;
    });
    // A mention or a thread may have arrived: the chips are read with the next quiet refresh.
    if (event.type === 'message' && (event.message.hiloDe !== undefined || event.message.body?.includes('@'))) reloadChatsSoon();
  }, [spaceId, spaces, myUserId, params.selectedChatId, reloadChatsSoon, reloadRailSoon]);
  // Opening a chat of the space reads it: its count goes away on the next load.
  const selectedInSpace = Boolean(params.selectedChatId && chats?.some((chat) => chat.id === params.selectedChatId));
  useEffect(() => {
    if (selectedInSpace && spaceId && params.selectedChatId) spaceChatsCache.patch(`${spaceId}:chats`, (current) => ({ ...current, chats: marcarLeido(current.chats, params.selectedChatId!) }));
  }, [params.selectedChatId, selectedInSpace, spaceId]);

  // What the open space's list shows is its rail count, also after leaving it (José 11/11).
  useEffect(() => {
    if (spaceId && chats) keepLiveUnread(spaceId, chats, myUserId);
  }, [spaces, spaceId, chats, myUserId]);
  // Switching spaces asks the server again: reads made elsewhere reach the other badges. Not on the first load.
  const shownSpace = useRef(spaceId);
  useEffect(() => {
    if (shownSpace.current === spaceId) return;
    shownSpace.current = spaceId;
    reloadRailSoon();
  }, [spaceId, reloadRailSoon]);

  const enter = useCallback(async (next: string | null) => {
    setDialog(null);
    // A space just created or joined is not in the old list (the fallback would send it back to personal); a known one switches at once.
    if (next && !spaces?.some((space) => space.id === next)) await reload(next);
    setCurrentSpaceId(next);
  }, [reload, spaces]);
  const open = useCallback((chat: ChatSummary) => {
    setDialog(null);
    setProfile(null);
    setJustOpened(chat);
    onOpenChat(chat.id);
    loadChats();
  }, [onOpenChat, loadChats]);
  const openChannel = useCallback((channel: ClientChannel) => spaceId && open(chatOfChannel(channel, spaceId)), [spaceId, open]);
  const directChatOf = useCallback(async (member: ClientWorkspaceMember): Promise<string | null> => {
    if (!spaceId || !member.userId) return null;
    const response = await createSpaceChat(jwt, spaceId, { kind: 'direct', memberIds: [member.userId] });
    return response.ok ? response.data.chatId : null;
  }, [spaceId, jwt]);
  const writeTo = useCallback(async (member: ClientWorkspaceMember) => {
    const chatId = await directChatOf(member);
    if (chatId && spaceId && member.userId) open(openedChat({ id: chatId, kind: 'direct', name: memberName(member), phone: member.phone, memberIds: [myUserId, member.userId] }, spaceId));
  }, [directChatOf, spaceId, myUserId, open]);
  const openAppChat = useCallback((app: DirectoryApp, chat: { chatId: string; botUserId: string }) => spaceId && open({ ...openedChat({ id: chat.chatId, kind: 'direct', name: app.name, memberIds: [myUserId, chat.botUserId] }, spaceId), appId: app.appId }), [spaceId, myUserId, open]);
  const apps = useSpaceApps({ jwt, spaceId, onChat: openAppChat });
  // Back from agentes after installing (José, 23/10): that space, then the app's detail once its directory is read.
  const [appReturn, setAppReturn] = useState(peekPendingAppReturn);
  useEffect(() => {
    if (!appReturn || !spaces) return;
    if (!spaces.some((space) => space.id === appReturn.spaceId && space.status === 'active')) {
      takePendingAppReturn();
      setAppReturn(null);
    } else if (currentId !== appReturn.spaceId) setCurrentSpaceId(appReturn.spaceId);
  }, [appReturn, spaces, currentId]);
  // A tap on «Ana quiere unirse» (José 16/12): that space, with its requests open.
  const [requestsOf, setRequestsOf] = useState(peekPendingRequests);
  useEffect(() => {
    if (!requestsOf || !spaces) return;
    const target = spaces.find((space) => space.id === requestsOf && space.status === 'active' && canManageMembers(space.role));
    if (target && currentId !== requestsOf) return setCurrentSpaceId(requestsOf);
    takePendingRequests();
    setRequestsOf(null);
    if (target) setDialog('requests');
  }, [requestsOf, spaces, currentId]);
  // Nobody waits any more in these: their notice goes from this browser, whoever answered.
  const answered = (spaces ?? []).filter((space) => space.pendingRequests === 0).map((space) => space.id).join(',');
  useEffect(() => {
    if (answered) void clearRequestsNotice(answered.split(','));
  }, [answered, spaces]);
  const { directory, openDirectory, message } = apps;
  useEffect(() => {
    if (!appReturn || spaceId !== appReturn.spaceId || !directory) return;
    takePendingAppReturn();
    setAppReturn(null);
    const app = directory.apps.find((one) => one.clientId === appReturn.clientId);
    // Pending 49: an installed app's 1:1; otherwise its detail.
    if (appReturn.chat && app?.installation) message(app);
    else openDirectory(app?.appId, appReturn.notices && app?.installation ? 'notices' : undefined);
  }, [appReturn, spaceId, directory, openDirectory, message]);
  const talkTo = useCallback(async (admin: { userId: string }) => {
    setRemoved(null);
    const response = await api<{ chatId: string }>('/chats', { jwt, body: { kind: 'direct', memberIds: [admin.userId] } });
    if (response.ok) onPersonalChat(response.data.chatId);
  }, [jwt, onPersonalChat]);
  const chatById = useCallback((chatId: string | null) => (chatId ? (chats?.find((chat) => chat.id === chatId) ?? (justOpened?.id === chatId ? justOpened : null)) : null), [chats, justOpened]);

  const layer: ReactNode = (
    <SpacesLayer
      jwt={jwt}
      myUserId={myUserId}
      me={params.me}
      personalUnread={params.personalUnread}
      online={params.online}
      spaces={spaces}
      current={current}
      dialog={dialog}
      joinCode={joinCode}
      invitee={inviting ?? (dialog === 'invite' ? current : null)}
      profile={profile}
      welcome={welcome}
      removed={removed}
      activityTab={activityTab}
      spaceChats={chats ?? []}
      on={{
        dialog: setDialog,
        enter: (next) => void enter(next),
        reload: () => void reload(),
        created: (space) => {
          void enter(space.id);
          // Just created: inviting the team is the next thing to do.
          setInviting(space);
        },
        closeInvite: () => {
          setInviting(null);
          setDialog(null);
        },
        channel: openChannel,
        profile: setProfile,
        writeTo: (member) => void writeTo(member),
        directChatOf,
        welcomeSeen: (then) => {
          if (!welcome) return;
          setSeen(markSpacesSeen([welcome.id]));
          if (then) void enter(welcome.id).then(() => then === 'directory' && setDialog('directory'));
        },
        removedSeen: () => setRemoved(null),
        talkTo: (admin) => void talkTo(admin),
        activity: (tab) => {
          setActivityTab(tab);
          // Closing it: what was read there changes the chips' counts.
          if (!tab) loadChats();
        },
        activityItem: (item) => {
          setActivityTab(null);
          params.onOpenMessage(item.chatId, item.seq);
        },
        openApp: (appId) => {
          setDialog(null);
          openDirectory(appId);
        },
      }}
    />
  );

  // The rail's badge for this space follows its list: reading a chat clears it at once (pending 108).
  const spacesShown = useMemo(() => withLiveUnread(spaces, current?.id ?? null, chats), [spaces, current?.id, chats]);

  return {
    current,
    spaces: spacesShown,
    hasRail: railSpaces(spaces).length > 0,
    chats,
    failed,
    reloadChats: loadChats,
    reloadSpaces: () => void reload(),
    chatById,
    openChat: open,
    onChatEvent,
    enter: (next: string | null) => void enter(next),
    openSwitcher: () => setDialog('switcher'),
    openChannels: () => setDialog('channels'),
    openInvite: () => setDialog('invite'),
    openWorkspace: (link: WorkspaceLink) => setDialog(link),
    openNewDirect: () => setDialog('newDirect'),
    /** The space's people (the phone's «Directorio» tab). */
    openDirectory: () => setDialog('directory'),
    activity,
    openActivity: setActivityTab,
    /** What covers the list right now, for the phone's bar to light its tab. */
    overlay: dialog === 'directory' ? 'directory' : activityTab,
    apps,
    layer: (
      <>
        {layer}
        {firstWelcome === 'show' && !dialog ? <WelcomePane jwt={jwt} detectedCode={joinCode} onPersonal={() => leaveWelcome(null)} onJoin={() => leaveWelcome('join')} onCreate={() => leaveWelcome('create')} /> : null}
        {current && apps.open ? <AppDirectory space={current} apps={apps} /> : null}
      </>
    ),
  };
}

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { SpaceQuickActions } from './apps/SpaceQuickActions';
import { Linking, ToastAndroid } from 'react-native';
import { appReturnFromLink, canManageMembers, joinCodeFromLink, newlyAddedSpaces, unreadChatCount, unreadElsewhere, welcomeGate, type ActivityItem, type ActivityType, type ClientChannel, type ClientWorkspace, type ClientWorkspaceMember, type DirectoryApp, type AppDetailTab } from '@lilachat/shared';
import { askForRequests, clearRequestsNotices, useAskedRequests } from './requestsNotice';
import type { ChatSummary } from '../api/client';
import { createChat } from '../contacts/contactsApi';
import { getSocket } from '../chat/socketClient';
import { useAlVolver } from '../ui/useAlVolver';
import { SpaceSwitcherButton } from '../ui/ChatsHeader';
import { setCurrentSpaceId, useCurrentSpaceId, useMySpaces } from './currentSpace';
import { forgetSpace, membersChanged, prefetchSpace } from './spaceCache';
import { SpaceSwitcherSheet } from './SpaceSwitcherSheet';
import { JoinSpaceScreen } from './JoinSpaceScreen';
import { CreateSpaceScreen } from './CreateSpaceScreen';
import { InviteToSpaceScreen } from './InviteToSpaceScreen';
import { ChannelsScreen } from './ChannelsScreen';
import { DirectoryScreen } from './DirectoryScreen';
import { MemberProfileScreen } from './MemberProfileScreen';
import { MembersScreen } from './MembersScreen';
import { SpaceSettingsScreen } from './SpaceSettingsScreen';
import { AddedToSpaceScreen } from './AddedToSpaceScreen';
import { AccessRemovedScreen } from './AccessRemovedScreen';
import { markSpacesSeen, useSeenSpaces } from './seenSpaces';
import { markWelcomeSeen, useWelcomeSeen } from './welcomeSeen';
import { WelcomeScreen } from './WelcomeScreen';
import { memberName } from './memberUi';
import { createSpaceChat, findSpaceChat } from './spacesApi';
import { ActivityScreen } from '../activity/ActivityScreen';
import type { WorkspaceLink } from './SpaceChatsScreen';
import { AppDirectoryScreen } from './apps/AppDirectoryScreen';
import { useSpaceApps } from './apps/useSpaceApps';
import { useLlamadas } from '../calls/ProveedorDeLlamadas';

type Sheet = 'switcher' | 'join' | 'create' | 'invite' | 'channels' | 'directory' | 'members' | 'requests' | 'settings' | 'newDirect' | 'apps' | null;

/** A chat of the space as the conversation opens it until the list brings it. */
const spaceChat = (chat: Pick<ChatSummary, 'id' | 'kind' | 'name' | 'phone' | 'memberIds' | 'channel'>, spaceId: string): ChatSummary => ({
  lastSeq: 0,
  unread: 0,
  othersReadSeq: 0,
  othersDeliveredSeq: 0,
  lastMessage: null,
  workspaceId: spaceId,
  ...chat,
});

/** A channel just joined or created, as the conversation opens it (the list fills the rest when it reloads). */
export const chatOfChannel = (channel: ClientChannel, spaceId: string): ChatSummary => spaceChat({ id: channel.id, kind: 'group', name: channel.name, memberIds: [], channel: { visibility: channel.visibility } }, spaceId);

/** Several messages in a row read the spaces' counters once. */
const ELSEWHERE_RELOAD_MS = 1500;

/**
 * The company spaces in the Chats tab (E1/E2): the header's title opens «Cambiar
 * de espacio» (design `e1-06`), and from there joining (e1-02/03), creating
 * (e1-04) and inviting (e1-05); the space's channels (e2-15/16), its directory
 * and profiles (e1-08/09), members, roles and requests (e1-10/11), settings
 * (e1-12), a 1:1 or a group inside it, «te agregaron» (e1-13) once per space
 * someone else added me to, and «ya no tienes acceso» (e1-14). The space open
 * is remembered; one left falls back to personal.
 */
export function useSpacesUi(params: { jwt: string; myUserId: string; me: { name: string; phone: string }; personalUnread: number; /** `null` while the personal list loads (the welcome waits for it). */ personalChats: number | null; onOpenChat: (chat: ChatSummary, seq?: number, openThread?: number) => void }) {
  const { jwt, myUserId, onOpenChat } = params;
  const currentId = useCurrentSpaceId();
  const { spaces, reload } = useMySpaces(jwt, myUserId);
  // Stable: the switcher asks again on each new `onOpen`, and an inline one asked 4–5 times a second while open (01/11).
  const reloadOnOpen = useCallback(() => void reload(), [reload]);
  const seen = useSeenSpaces();
  const [sheet, setSheet] = useState<Sheet>(null);
  /** A space's join link (pending 47): Android opens the app on it, and «Unirme» opens with its code. */
  const [joinCode, setJoinCode] = useState<string | null>(null);
  const [appReturn, setAppReturn] = useState<{ spaceId: string; clientId: string; chat?: true; notices?: true } | null>(null);
  const [appsInitialId, setAppsInitialId] = useState<string | null>(null);
  /** «/avisos» at the end of the link (José, 13/11): the app opens on its Avisos tab. */
  const [appsInitialTab, setAppsInitialTab] = useState<AppDetailTab | undefined>(undefined);
  /** While the return opens its app, the «te agregaron» screen waits: two windows at once and the second never showed (emulator, 23/10). */
  const [returning, setReturning] = useState(false);
  useEffect(() => {
    const openLink = (url: string | null) => {
      // Back from agentes after installing an app (José, 23/10): that space, on the app's detail.
      const back = appReturnFromLink(url);
      if (back) return void setAppReturn(back);
      const code = joinCodeFromLink(url);
      if (!code) return;
      // The join opens below once the welcome is decided: a new account sees the code inside it (e-01).
      setJoinCode(code);
    };
    void Linking.getInitialURL().then(openLink);
    const subscription = Linking.addEventListener('url', (event) => openLink(event.url));
    return () => subscription.remove();
  }, []);
  const [inviting, setInviting] = useState<ClientWorkspace | null>(null);
  const [profile, setProfile] = useState<ClientWorkspaceMember | null>(null);
  const [removed, setRemoved] = useState<ClientWorkspace | null>(null);
  const [listChats, setListChats] = useState<ChatSummary[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [activityTab, setActivityTab] = useState<ActivityType | null>(null);
  const current = spaces?.find((space) => space.id === currentId && space.status === 'active') ?? null;

  // A space I left, or where access was removed: back to personal, saying why when it was removed.
  useEffect(() => {
    if (!spaces || !currentId || current) return;
    const lost = spaces.find((space) => space.id === currentId && space.status === 'deactivated');
    if (lost) setRemoved(lost);
    setCurrentSpaceId(null);
  }, [spaces, currentId, current]);
  // Entering a space: its directory, mentions and channels are on their way before anyone taps (22/10).
  useEffect(() => {
    if (current?.id) prefetchSpace(jwt, current.id);
  }, [jwt, current?.id]);
  // A space I am no longer active in leaves nothing behind: not its directory, not its channels.
  const activeIds = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!spaces) return;
    const now = new Set(spaces.filter((space) => space.status === 'active').map((space) => space.id));
    for (const id of activeIds.current) if (!now.has(id)) forgetSpace(id);
    activeIds.current = now;
  }, [spaces]);
  // A request, approved, added or deactivated somewhere else: read them again, also on coming back to the app.
  useEffect(() => {
    const socket = getSocket();
    const onChanged = () => void reload();
    // A space's people changed (22/10): its directories refresh where they are open.
    const onMembers = (frame: { workspaceId?: string }) => frame.workspaceId && membersChanged(frame.workspaceId);
    socket?.on('workspaces.changed', onChanged);
    socket?.on('workspace.members.changed', onMembers);
    return () => {
      socket?.off('workspaces.changed', onChanged);
      socket?.off('workspace.members.changed', onMembers);
    };
  }, [reload]);
  useAlVolver(true, () => void reload());
  // The first list after installing seeds what was already seen: only spaces added from now on are greeted.
  useEffect(() => {
    if (spaces && seen === null) markSpacesSeen(spaces.map((space) => space.id));
  }, [spaces, seen]);
  const welcome = spaces && seen ? (newlyAddedSpaces(spaces, seen)[0] ?? null) : null;
  // «¿Cómo vas a usar Lilachat?» (e-01, pending 5): once, only for a new account.
  const welcomeSeen = useWelcomeSeen();
  const firstWelcome = welcomeGate({ seen: welcomeSeen, spaces, personalChats: params.personalChats });
  useEffect(() => {
    if (firstWelcome === 'skip' && welcomeSeen !== true) markWelcomeSeen();
  }, [firstWelcome, welcomeSeen]);
  useEffect(() => {
    if (joinCode && firstWelcome === 'skip') setSheet((open) => open ?? 'join');
  }, [joinCode, firstWelcome]);
  const leaveWelcome = useCallback((next: Sheet) => {
    markWelcomeSeen();
    if (next) setSheet(next);
    else setJoinCode(null);
  }, []);

  const enter = useCallback(async (spaceId: string | null) => {
    setSheet(null);
    // A space just created or joined is not in the old list (the fallback above would send it back to personal); a known one switches at once.
    if (spaceId && !spaces?.some((space) => space.id === spaceId)) await reload(spaceId);
    setCurrentSpaceId(spaceId);
  }, [reload, spaces]);
  const openChannel = useCallback((channel: ClientChannel) => {
    setSheet(null);
    if (current) onOpenChat(chatOfChannel(channel, current.id));
  }, [current, onOpenChat]);
  const { llamar } = useLlamadas();
  /** «Llamar» in the directory (José 16/12): the 1:1 of this space, created if it is the first time, and the call in it. */
  const callMember = useCallback(async (member: ClientWorkspaceMember) => {
    if (!current || !member.userId) return;
    const response = await createSpaceChat(jwt, current.id, { kind: 'direct', memberIds: [member.userId] });
    if (response.ok) llamar(response.data.chatId, memberName(member), false);
    else ToastAndroid.show(response.message ?? 'No se pudo llamar.', ToastAndroid.SHORT);
  }, [current, jwt, llamar]);
  const writeTo = useCallback(async (member: ClientWorkspaceMember) => {
    if (!current || !member.userId) return;
    const response = await createSpaceChat(jwt, current.id, { kind: 'direct', memberIds: [member.userId] });
    if (!response.ok) return;
    setSheet(null);
    setProfile(null);
    setReloadKey((key) => key + 1);
    onOpenChat(spaceChat({ id: response.data.chatId, kind: 'direct', name: memberName(member), phone: member.phone, memberIds: [myUserId, member.userId] }, current.id));
  }, [current, jwt, myUserId, onOpenChat]);
  const talkToAdmin = useCallback(async (admin: { userId: string; name?: string; phone: string }) => {
    const response = await createChat(jwt, { kind: 'direct', memberIds: [admin.userId] });
    setRemoved(null);
    if (response.ok) onOpenChat({ id: response.data.chatId, kind: 'direct', name: admin.name, phone: admin.phone, memberIds: [myUserId, admin.userId], lastSeq: 0, unread: 0, othersReadSeq: 0, othersDeliveredSeq: 0, lastMessage: null });
  }, [jwt, myUserId, onOpenChat]);
  /** A chat of any of my spaces, the open one first: «Llamadas» lists them all together. */
  const findChat = useCallback(async (chatId: string): Promise<ChatSummary | null> => {
    const ids = (spaces ?? []).filter((space) => space.status === 'active').map((space) => space.id);
    for (const spaceId of [...new Set([...(current ? [current.id] : []), ...ids])]) {
      const chat = await findSpaceChat(jwt, spaceId, chatId);
      if (chat) return chat;
    }
    return null;
  }, [spaces, current, jwt]);
  const openWorkspace = useCallback((link: WorkspaceLink) => setSheet(link), []);
  const openActivityItem = useCallback(async (item: ActivityItem, tab: ActivityType) => {
    if (!current) return;
    const chat = listChats.find((one) => one.id === item.chatId) ?? (await findSpaceChat(jwt, current.id, item.chatId));
    if (!chat) return;
    setActivityTab(null);
    // A row of «Hilos» is the thread itself (its root is the item): it opens the thread over the chat. A mention or a reaction on a message that has replies still lands on the message.
    onOpenChat(chat, item.seq, tab === 'threads' && item.thread ? item.seq : undefined);
  }, [current, listChats, jwt, onOpenChat]);
  // The 1:1 with an app (design e-26): opened from «Apps» or the directory; the list brings it with its first message.
  const openAppChat = useCallback((app: DirectoryApp, chat: { chatId: string; botUserId: string }) => {
    if (!current) return;
    setSheet(null);
    onOpenChat({ ...spaceChat({ id: chat.chatId, kind: 'direct', name: app.name, memberIds: [myUserId, chat.botUserId] }, current.id), appId: app.appId, avatarUrl: app.avatarUrl });
  }, [current, myUserId, onOpenChat]);
  const apps = useSpaceApps({ jwt, spaceId: current?.id ?? null, active: true, onChat: openAppChat });
  useEffect(() => {
    if (!appReturn || !spaces) return;
    if (!spaces.some((space) => space.id === appReturn.spaceId && space.status === 'active')) return void setAppReturn(null);
    if (currentId !== appReturn.spaceId) setCurrentSpaceId(appReturn.spaceId);
  }, [appReturn, spaces, currentId]);
  const { reload: reloadApps, message: messageApp } = apps;
  useEffect(() => {
    if (!appReturn || current?.id !== appReturn.spaceId) return;
    const wanted = appReturn;
    setAppReturn(null);
    setReturning(true);
    void reloadApps()
      .then((directory) => {
        const app = directory?.apps.find((one) => one.clientId === wanted.clientId);
        // Pending 49: «/chat» opens an installed app's 1:1; otherwise its detail.
        if (wanted.chat && app?.installation) return messageApp(app);
        setAppsInitialId(app?.appId ?? null);
        setAppsInitialTab(wanted.notices && app?.installation ? 'notices' : undefined);
        setSheet('apps');
      })
      .finally(() => setReturning(false));
  }, [appReturn, current?.id, reloadApps, messageApp]);
  const openNewDirect = useCallback(() => setSheet('newDirect'), []);

  // A tap on «Ana quiere unirse» (José 16/12): that space, with its requests open.
  const askedRequests = useAskedRequests();
  useEffect(() => {
    if (!askedRequests || !spaces) return;
    const target = spaces.find((space) => space.id === askedRequests && space.status === 'active' && canManageMembers(space.role));
    if (target && currentId !== askedRequests) return setCurrentSpaceId(askedRequests);
    askForRequests(null);
    if (target) setSheet('requests');
  }, [askedRequests, spaces, currentId]);
  // Nobody waits any more in these: their notice goes from this phone, whoever answered.
  const answered = (spaces ?? []).filter((space) => space.pendingRequests === 0).map((space) => space.id).join(',');
  useEffect(() => {
    if (answered) void clearRequestsNotices(answered.split(','));
  }, [answered, spaces]);

  // A message in personal or in another space is not missed (José, 22/10): the title carries how many chats wait elsewhere.
  const elsewhere = unreadElsewhere({ spaces, currentId: current?.id ?? null, personalUnread: params.personalUnread });
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reloadSoon = useCallback(() => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(() => void reload(), ELSEWHERE_RELOAD_MS);
  }, [reload]);
  useEffect(() => () => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
  }, []);
  const title: ReactNode = <SpaceSwitcherButton space={current ?? null} elsewhere={elsewhere} onPress={() => setSheet('switcher')} />;
  /** The space's ⚡ (design e-30): the apps' actions without entering a channel. It stays in the folded bar too. */
  const titleActions: ReactNode = current ? <SpaceQuickActions jwt={jwt} spaceId={current.id} spaceName={current.name} myName={params.me?.name ?? undefined} /> : null;

  const commonChannels = profile?.userId ? listChats.filter((chat) => chat.channel && chat.memberIds.includes(profile.userId!)).map((chat) => chat.name ?? '') : [];
  const layer: ReactNode = (
    <>
      <SpaceSwitcherSheet visible={sheet === 'switcher'} spaces={spaces} currentId={current?.id ?? null} me={params.me} personalUnread={params.personalUnread} onPick={(spaceId) => void enter(spaceId)} onJoin={() => setSheet('join')} onCreate={() => setSheet('create')} onClose={() => setSheet(null)} onOpen={reloadOnOpen} />
      <JoinSpaceScreen visible={sheet === 'join'} jwt={jwt} initialCode={joinCode} onJoined={(spaceId) => void enter(spaceId)} onClose={() => { setSheet(null); setJoinCode(null); void reload(); }} />
      <CreateSpaceScreen
        visible={sheet === 'create'}
        jwt={jwt}
        onJoinInstead={() => setSheet('join')}
        onCreated={(space) => {
          void enter(space.id);
          // Just created: inviting the team is the next thing to do.
          setInviting(space);
        }}
        onClose={() => setSheet(null)}
      />
      {inviting || sheet === 'invite' ? <InviteToSpaceScreen space={inviting ?? current} jwt={jwt} onClose={() => { setInviting(null); setSheet(null); }} /> : null}
      {sheet === 'channels' ? <ChannelsScreen space={current} jwt={jwt} onOpenChannel={openChannel} onClose={() => setSheet(null)} /> : null}
      {current && (sheet === 'directory' || sheet === 'newDirect') ? (
        <DirectoryScreen space={current} jwt={jwt} myUserId={myUserId} picking={sheet === 'newDirect'} onOpenMember={setProfile} onMessage={(member) => void writeTo(member)} onCall={(member) => void callMember(member)} onInvite={current.joinCode ? () => setSheet('invite') : undefined} onClose={() => setSheet(null)} />
      ) : null}
      {current && profile ? <MemberProfileScreen space={current} member={profile} isMe={profile.userId === myUserId} commonChannels={commonChannels} onMessage={() => void writeTo(profile)} onClose={() => setProfile(null)} /> : null}
      {current && (sheet === 'members' || sheet === 'requests') ? (
        <MembersScreen space={current} jwt={jwt} myUserId={myUserId} initialTab={sheet === 'requests' ? 'pending' : 'active'} onInvite={() => setSheet('invite')} onChanged={() => void reload()} onClose={() => setSheet(null)} />
      ) : null}
      {current && sheet === 'apps' ? <AppDirectoryScreen space={current} apps={apps} jwt={jwt} initialAppId={appsInitialId} initialTab={appsInitialTab} onClose={() => { setSheet(null); setAppsInitialId(null); setAppsInitialTab(undefined); }} /> : null}
      {current && sheet === 'settings' ? <SpaceSettingsScreen space={current} jwt={jwt} onSaved={() => void reload()} onClose={() => setSheet(null)} onOpenApp={(appId) => { setAppsInitialId(appId); setSheet('apps'); }} onDeleted={() => { setSheet(null); void enter(null); void reload(); }} /> : null}
      {firstWelcome === 'show' && !sheet ? <WelcomeScreen jwt={jwt} detectedCode={joinCode} onPersonal={() => leaveWelcome(null)} onJoin={() => leaveWelcome('join')} onCreate={() => leaveWelcome('create')} /> : null}
      {welcome && !sheet && !appReturn && !returning ? (
        <AddedToSpaceScreen
          space={welcome}
          jwt={jwt}
          onEnter={() => { markSpacesSeen([welcome.id]); void enter(welcome.id); }}
          onDirectory={() => { markSpacesSeen([welcome.id]); void enter(welcome.id).then(() => setSheet('directory')); }}
          onLater={() => markSpacesSeen([welcome.id])}
        />
      ) : null}
      {current ? <ActivityScreen visible={activityTab !== null} space={current} jwt={jwt} myUserId={myUserId} initialTab={activityTab ?? 'mentions'} onOpen={(item, tab) => void openActivityItem(item, tab)} onClose={() => { setActivityTab(null); setReloadKey((key) => key + 1); }} /> : null}
      {removed ? <AccessRemovedScreen space={removed} onPersonal={() => setRemoved(null)} onTalkTo={(admin) => void talkToAdmin(admin)} /> : null}
    </>
  );

  // Directorio, and Menciones where the bar has it (`bottomTabs`), as tabs (22/10): mounted once and hidden, like Chats; no window that slides in.
  const directoryTab: ReactNode = current ? <DirectoryScreen embedded space={current} jwt={jwt} myUserId={myUserId} onOpenMember={setProfile} onMessage={(member) => void writeTo(member)} onCall={(member) => void callMember(member)} onClose={() => undefined} /> : null;
  const mentionsTab = (active: boolean): ReactNode => (current ? <ActivityScreen embedded visible={active} space={current} jwt={jwt} myUserId={myUserId} initialTab="mentions" onOpen={(item, tab) => void openActivityItem(item, tab)} onClose={() => undefined} /> : null);
  return {
    current,
    /** Am I in any company space? `null` while it loads (who an update is for, José 24/10). */
    inSpaces: spaces === null ? null : spaces.some((space) => space.status === 'active'),
    title,
    titleActions,
    /** The «N sin leer» under «Chats» in a space: what its list last showed. */
    unread: unreadChatCount(listChats),
    layer,
    directoryTab,
    mentionsTab,
    openChannels: () => setSheet('channels'),
    /** Opens a space by id: «Ver incógnitos», in the help page of the settings, enters one the switcher does not list. */
    enter: (spaceId: string | null) => void enter(spaceId),
    /** The space's card and page in «Ajustes» (José 16/12, option B). */
    settingsSection: current ? { space: current, apps: (apps.directory?.apps ?? []).filter((app) => app.installation).map((app) => app.name), open: (link: 'settings' | 'members' | 'channels' | 'apps' | 'invite' | 'switch') => setSheet(link === 'switch' ? 'switcher' : link) } : null,
    openInvite: () => setSheet('invite'),
    /** A chat of the open space as its list shows it, at once. */
    chatOf: (chatId: string) => listChats.find((chat) => chat.id === chatId),
    findChat,
    /** A message arrived in a chat outside the personal list: the spaces' counters are read again, once per burst. */
    reloadSoon,
    openRequests: () => setSheet('requests'),
    listProps: { reloadKey, onWorkspace: openWorkspace, onNewDirect: openNewDirect, onChats: setListChats, onRefresh: reload, onActivity: setActivityTab, apps, onExploreApps: () => setSheet('apps') },
  };
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, AtSign, ChevronDown, ChevronRight, Copy, Hash, MessagesSquare, PanelLeftClose, Plus, Search, Settings, UserPlus, type LucideIcon } from 'lucide-react';
import { SharedSectionTitle, ShareInvitesCard } from './SharedChannelsWeb';
import { anyChatUnread, clientChatIds, requestsFor, spaceListReady, spaceSections, splitArchived, splitClients, unreadChatCount, type ActivityType, type ClientWorkspace, type SpaceSectionKey } from '@lilachat/shared';
import { Avatar } from '../ui/Avatar';
import { ChatRow } from '../chat/FilaDeChat';
import { copiarTexto } from '../chat/copiarTexto';
import type { ChatAction } from '../chat/menuDelChat';
import type { ChatSummary } from '../chat/types';
import { SpaceTitleMenu, type WorkspaceLink } from './SpaceTitleMenu';
import { AppsSection } from './apps/AppsSection';
import { SpaceQuickActions } from './apps/SpaceQuickActions';
import { InstallStrip } from '../pwa/InstallStrip';
import { BirthdayReminderStrip } from '../profile/BirthdayReminderStrip';
import type { SpaceApps } from './apps/useSpaceApps';
import { useSpaceClients } from './clients/useSpaceClients';
import { ClientsSection } from './clients/ClientsSection';
import { ArchivedClients } from './clients/ArchivedClients';
import { ChannelRow } from './ChannelRow';
import { PendingRequestsRow } from './PendingRequestsRow';
import { readAllChats } from '../chat/readAllChats';
import { CollapseButton, PhoneBrandButton, PhoneChatsHeading, PhoneListFrame, ProfileButton, SpaceBrandPicture } from '../chat/phoneList/PhoneListHeader';
import { DESKTOP_SECTION_LABEL, PHONE_LIST_CARD, PHONE_SECTION_LABEL } from '../chat/phoneList/phoneListLayout';
import { useBackCloses } from '../pwa/useBackCloses';
import { useLilaChat } from '../chat/voice/dictate';

export type { WorkspaceLink } from './SpaceTitleMenu';

type Props = {
  space: ClientWorkspace;
  /** `null` while the first load is on its way. */
  chats: ChatSummary[] | null;
  failed: boolean;
  onRetry: () => void;
  yo: string;
  me: { name?: string | null; phone: string };
  selectedChatId: string | null;
  onOpenChat: (chat: ChatSummary) => void;
  onAccion: (chat: ChatSummary, accion: ChatAction) => void;
  onSwitch: () => void;
  onChannels: () => void;
  onInvite: () => void;
  onWorkspace: (link: WorkspaceLink) => void;
  onNewDirect: () => void;
  /** New mentions and threads, and «Menciones y actividad» (design e-19). */
  activity?: { mentions: number; threads: number };
  onActivity?: (tab: ActivityType) => void;
  /** The foot with me and «Ajustes»: only without the rail. */
  onSettings?: () => void;
  width?: number;
  onCollapse?: () => void;
  /** «Apps» (design e-23) and its directory. */
  apps?: SpaceApps;
  /** The ⚡ of the header (design e-30) asks the space's apps for their actions. */
  jwt?: string;
  /** One column, like the APK (José 06/11): the title switches spaces, me in the corner, no code at the foot. */
  phone?: boolean;
  /** The desk with its rail (One UI batch 3): the phone's look beside the rail, without the floating bar or my avatar. */
  desk?: boolean;
  /** Chats with something new elsewhere: a phone has no rail to show them. */
  elsewhere?: number;
  onProfile?: () => void;
  /** Says what failed («Marcar todo como leído»). */
  onNotice?: (text: string) => void;
};

/**
 * The left panel inside a company space, like Slack (design
 * `s-03-lista-con-secciones`): the space's name opens the switcher, CANALES as
 * short rows with «Agregar canal», GRUPOS and MENSAJES DIRECTOS as in the
 * personal list, each section folded with its arrow, and the code to copy at
 * the foot. Hilos and Menciones share one card, with the read-all link
 * under it (One UI redesign, José 15/12). On a phone the brand row and a big
 * «Chats» scroll with the list, and the ⚡ and my avatar stay pinned on top.
 */
export function SpaceChatList(props: Props) {
  const { space, chats } = props;
  const [query, setQuery] = useState('');
  useBackCloses(Boolean(query), () => setQuery(''));
  const [folded, setFolded] = useState<ReadonlySet<SpaceSectionKey>>(new Set());
  const [copied, setCopied] = useState(false);
  const [openArchived, setOpenArchived] = useState(false);
  useBackCloses(openArchived, () => setOpenArchived(false));
  // An archived chat leaves the sections, like in the personal list; «Archivados» shows them.
  const split = useMemo(() => splitArchived(chats ?? [], openArchived), [chats, openArchived]);
  // Pending 21: the client channels leave «Canales» for «Clientes» and its «Archivados».
  const clients = useSpaceClients(props.jwt, space.id, useMemo(() => (chats ?? []).filter((chat) => chat.kind === 'group').map((chat) => chat.id).join(','), [chats]));
  const [foldedClients, setFoldedClients] = useState(false);
  const [openArchivedClients, setOpenArchivedClients] = useState(false);
  const ready = spaceListReady({ chats, clients });
  const clientIds = useMemo(() => clientChatIds(clients ?? []), [clients]);
  // One's own chat with the space's Lila (José 17/12): pinned on top; asked for the first time, the list brings it.
  const lila = useLilaChat(props.jwt, space.id);
  const lilaListed = !lila || !chats || chats.some((chat) => chat.id === lila.chatId);
  const reloadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (lilaListed || reloadedFor.current === lila?.chatId) return;
    reloadedFor.current = lila?.chatId ?? null;
    props.onRetry();
  }, [lilaListed, lila?.chatId]);
  const sections = useMemo(() => {
    const text = query.trim().toLowerCase();
    const visible = split.shown.filter((chat) => !clientIds.has(chat.id) && (!text || (chat.name ?? chat.phone ?? '').toLowerCase().includes(text)));
    return spaceSections(visible.map((chat) => ({ ...chat, lastAt: chat.lastMessage?.at })), lila?.chatId);
  }, [split, query, clientIds, lila?.chatId]);
  // On top of everything, «Clientes» included (José 17/12).
  const lilaSection = sections.find((section) => section.key === 'lila');
  // The list's search reaches the live clients (ClientsSection pages them, José 29/10); «Archivados» has its own.
  const clientSplit = useMemo(() => splitClients(clients ?? [], (chats ?? []).map((chat) => ({ ...chat, lastAt: chat.lastMessage?.at }))), [clients, chats]);
  const toggle = (key: SpaceSectionKey) => setFolded((before) => {
    const next = new Set(before);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });
  const copyCode = async () => {
    if (space.joinCode && (await copiarTexto(space.joinCode))) setCopied(true);
  };

  const phone = Boolean(props.phone || props.desk);
  const card = phone ? PHONE_LIST_CARD : undefined;
  const readAll = props.jwt && anyChatUnread(chats ?? []) ? async () => {
    if (!(await readAllChats(props.jwt ?? '', space.id))) props.onNotice?.('No se pudo marcar todo como leído. Revisa tu conexión.');
  } : undefined;
  const quickActions = props.jwt ? <SpaceQuickActions jwt={props.jwt} spaceId={space.id} spaceName={space.name} /> : null;
  const body = (
    <>
      {props.jwt ? <InstallStrip jwt={props.jwt} /> : null}
      <BirthdayReminderStrip jwt={props.jwt} userId={props.yo} />
      <div className="px-3 pb-2">
        <label className={`flex items-center gap-2 rounded-full bg-surface ${phone ? 'h-11 px-4' : 'px-3 py-2'}`}>
          <Search size={phone ? 18 : 16} className="shrink-0 text-on-surface-variant" />
          <input data-testid="buscar-en-espacio" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Buscar en ${space.name}`} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-on-surface-variant" />
        </label>
      </div>
      {props.onActivity ? <ActivityCard activity={props.activity} onActivity={props.onActivity} onReadAll={readAll ? () => void readAll() : undefined} /> : null}
      <PendingRequestsRow space={space} onOpen={() => props.onWorkspace('requests')} />
      <div className={phone ? 'pb-2' : 'min-h-0 flex-1 overflow-y-auto pb-2'}>
        {props.failed && chats === null ? (
          <button type="button" onClick={props.onRetry} className="mx-3 mt-2 w-[calc(100%-24px)] rounded-xl bg-error/10 px-4 py-3 text-left text-[13px] text-error">No se pudo cargar el espacio. Toca para reintentar.</button>
        ) : null}
        {!ready && !props.failed ? <div data-testid="espacio-cargando" className="space-y-2 px-3 pt-1">{[0, 1, 2, 3].map((index) => <div key={index} className="h-10 animate-pulse rounded-lg bg-background" />)}</div> : null}
        {ready && chats?.length === 0 && !query ? (
          <div data-testid="espacio-vacio" className="mx-3 mt-2 rounded-xl border border-outline/15 p-4">
            <p className="font-bold">{`Bienvenido a ${space.name}`}</p>
            <p className="mt-1 text-[13px] text-on-surface-variant">Únete a un canal o crea el primero, e invita a tu equipo.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" data-testid="espacio-ver-canales" onClick={props.onChannels} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary text-sm font-semibold text-on-primary"><Hash size={15} /> Canales</button>
              <button type="button" data-testid="espacio-invitar" onClick={props.onInvite} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-outline/25 text-sm font-semibold"><UserPlus size={15} className="text-primary" /> Invitar</button>
            </div>
          </div>
        ) : null}
        {ready && lilaSection ? (
          <div data-testid="seccion-lila" className={`pt-1 ${card ?? ''}`}>
            {lilaSection.chats.map((chat) => <ChatRow key={chat.id} chat={chat} yo={props.yo} seleccionado={chat.id === props.selectedChatId} onSelect={() => props.onOpenChat(chat)} onAccion={props.onAccion} />)}
          </div>
        ) : null}
        {ready ? (
          <ClientsSection jwt={props.jwt} spaceId={space.id} live={clientSplit.live} query={query} archived={clientSplit.archived} archivedUnread={clientSplit.archivedUnread} folded={foldedClients} onToggle={() => setFoldedClients((before) => !before)} selectedChatId={props.selectedChatId} onOpen={props.onOpenChat} onArchived={() => setOpenArchivedClients(true)} cardClass={card} />
        ) : null}
        {props.jwt ? <ShareInvitesCard jwt={props.jwt} space={space} onAnswered={props.onRetry} /> : null}
        {ready && (chats?.length || query)
          ? sections.map((section, index) => section.key === 'lila' ? null : section.key === 'apps' ? (
              props.apps ? <AppsSection key="apps" chats={section.chats} apps={props.apps} folded={folded.has('apps')} onToggle={() => toggle('apps')} selectedChatId={props.selectedChatId} onOpenChat={props.onOpenChat} cardClass={card} /> : null
            ) : (
              <section key={section.key} data-testid={`seccion-${section.key}`} className={section.space ? sharedBlockClass(!sections[index + 1]?.space) : 'pt-1'}>
                <div className="flex items-center pr-2">
                  <button type="button" data-testid={`plegar-${section.key}`} aria-expanded={!folded.has(section.key)} onClick={() => toggle(section.key)} className="flex h-10 flex-1 items-center gap-1.5 px-4 text-left">
                    {folded.has(section.key) ? <ChevronRight size={14} className="text-on-surface-variant" /> : <ChevronDown size={14} className="text-on-surface-variant" />}
                    {section.space ? <SharedSectionTitle space={section.space} /> : <span className={`flex-1 ${phone ? PHONE_SECTION_LABEL : DESKTOP_SECTION_LABEL}`}>{section.title}</span>}
                    <span className="text-[11px] text-on-surface-variant">{section.chats.length}</span>
                  </button>
                  {section.key === 'groups' || section.space ? null : (
                    <button type="button" data-testid={`nuevo-${section.key}`} aria-label={newInSection(section.key)} title={newInSection(section.key)} onClick={section.key === 'channels' ? props.onChannels : props.onNewDirect} className="grid h-8 w-8 place-items-center rounded-full text-on-surface-variant hover:bg-surface"><Plus size={16} /></button>
                  )}
                </div>
                {folded.has(section.key) ? null : (
                  <div className={card}>
                    {section.chats.map((chat) =>
                      section.key === 'channels' || section.space ? (
                        <ChannelRow key={chat.id} chat={chat} nested={Boolean(section.space)} open={chat.id === props.selectedChatId} onOpen={() => props.onOpenChat(chat)} />
                      ) : (
                        <ChatRow key={chat.id} chat={chat} yo={props.yo} seleccionado={chat.id === props.selectedChatId} onSelect={() => props.onOpenChat(chat)} onAccion={props.onAccion} />
                      )
                    )}
                    {section.key === 'channels' ? (
                      <button type="button" data-testid="agregar-canal" onClick={props.onChannels} className="flex h-11 w-full items-center gap-3 px-4 text-sm font-semibold text-primary hover:bg-background"><Plus size={16} /> Agregar canal</button>
                    ) : null}
                  </div>
                )}
              </section>
            ))
          : null}
        {split.archived > 0 ? (
          <button type="button" data-testid="espacio-archivados" onClick={() => setOpenArchived((open) => !open)} className="flex h-10 w-full items-center gap-2.5 border-t border-outline/10 px-4 text-left text-sm text-on-surface-variant hover:bg-surface">
            <Archive size={16} />
            {openArchived ? 'Volver a los chats del espacio' : `Archivados (${split.archived})`}
          </button>
        ) : null}
      </div>
    </>
  );

  return (
    <aside data-testid="panel-espacio" className={`flex h-full w-full min-w-0 flex-col bg-list ${props.width ? 'shrink-0' : 'border-r border-outline/15 md:w-[340px] md:shrink-0 lg:w-[400px]'}`} style={props.width ? { width: props.width } : undefined}>
      {phone ? (
        <PhoneListFrame desk={props.desk} actions={<>{props.onCollapse ? <CollapseButton onCollapse={props.onCollapse} /> : null}{quickActions}{props.desk ? null : <ProfileButton me={props.me} onClick={props.onProfile} />}</>}>
          <PhoneChatsHeading unread={unreadChatCount(chats)} brand={<PhoneBrandButton testId="titulo-espacio" picture={props.desk ? undefined : <SpaceBrandPicture space={space} />} name={space.name} elsewhere={props.elsewhere} pending={requestsFor(space) > 0} onClick={props.onSwitch} />} />
          {body}
        </PhoneListFrame>
      ) : (
        <>
          <header className="flex items-center gap-2 px-4 py-3">
            <SpaceTitleMenu space={space} onOpen={props.onWorkspace} onSwitch={props.onSwitch} />
            {quickActions}
            <button type="button" data-testid="btn-invitar-espacio" aria-label="Invitar personas" title="Invitar personas" onClick={props.onInvite} className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface">
              <UserPlus size={18} />
            </button>
            {props.onCollapse ? (
              <button type="button" aria-label="Plegar la lista" title="Plegar la lista" onClick={props.onCollapse} className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface">
                <PanelLeftClose size={18} />
              </button>
            ) : null}
          </header>
          {body}
        </>
      )}
      {openArchivedClients ? (
        <ArchivedClients
          archived={clientSplit.archived}
          onClose={() => setOpenArchivedClients(false)}
          onOpen={(chat) => {
            setOpenArchivedClients(false);
            props.onOpenChat(chat);
          }}
        />
      ) : null}
      {space.joinCode && !phone ? (
        <div className="flex items-center gap-2 border-t border-outline/15 px-4 py-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-on-surface-variant">Código</span>
          <span data-testid="codigo-del-espacio" className="rounded-md border border-outline/20 px-2 py-0.5 font-mono text-[13px] font-semibold text-primary">{space.joinCode}</span>
          <button type="button" data-testid="copiar-codigo-del-espacio" onClick={() => void copyCode()} className="ml-auto flex h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-primary hover:bg-background"><Copy size={14} /> {copied ? 'Copiado' : 'Copiar'}</button>
        </div>
      ) : null}
      {props.onSettings && !phone ? (
      <footer className="flex items-center gap-3 border-t border-outline/15 bg-primary/5 px-4 py-3">
        <Avatar name={props.me.name ?? props.me.phone} size={36} />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{props.me.name ?? props.me.phone}</p>
        <button type="button" aria-label="Ajustes" onClick={props.onSettings} className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface"><Settings size={18} /></button>
      </footer>
      ) : null}
    </aside>
  );
}

/**
 * Hilos and Menciones (One UI redesign, José 15/12, prototype `listChats`):
 * one card split in two halves, each with its count, and the read-all link
 * under it while something is unread.
 */
function ActivityCard(props: { activity?: { mentions: number; threads: number }; onActivity: (tab: ActivityType) => void; onReadAll?: () => void }) {
  return (
    <div className="px-3 pb-1">
      <div data-testid="tarjeta-actividad" className="grid grid-cols-2 rounded-[26px] bg-surface p-1.5">
        <ActivityHalf testId="chip-hilos" Icon={MessagesSquare} label="Hilos" count={props.activity?.threads ?? 0} onClick={() => props.onActivity('threads')} />
        <ActivityHalf testId="chip-menciones" Icon={AtSign} label="Menciones" count={props.activity?.mentions ?? 0} onClick={() => props.onActivity('mentions')} />
      </div>
      <div className="flex min-h-[8px] justify-end px-1">
        {props.onReadAll ? <button type="button" data-testid="marcar-todo-leido" onClick={props.onReadAll} className="py-1.5 text-[13px] font-bold text-primary">Marcar todo como leído</button> : null}
      </div>
    </div>
  );
}

function ActivityHalf(props: { testId: string; Icon: LucideIcon; label: string; count: number; onClick: () => void }) {
  return (
    <button type="button" data-testid={props.testId} onClick={props.onClick} className="flex min-h-[46px] items-center justify-center gap-2 rounded-[20px] text-sm font-bold hover:bg-background">
      <props.Icon size={18} className="text-primary" />
      {props.label}
      {props.count > 0 ? <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-badge px-1.5 text-[12px] font-extrabold text-on-badge">{props.count}</span> : null}
    </button>
  );
}

/** A space creates channels, not groups (pending 109, José 28/10): the groups section has no «+». */
const NEW_IN_SECTION: Record<'channels' | 'directs' | 'apps', string> = { channels: 'Agregar canal', directs: 'Nuevo mensaje directo', apps: 'Agregar apps' };
const newInSection = (key: SpaceSectionKey): string => (key === 'channels' || key === 'directs' || key === 'apps' ? NEW_IN_SECTION[key] : '');

/**
 * The block of one owner space's channels (José 19/11, like Slack's «External
 * connections»): a thin full-width line above each block, and one more under
 * the last, so the group never mixes with the own channels. No tinted card.
 */
const sharedBlockClass = (last: boolean): string => `mt-1 border-t border-outline/15 py-1 ${last ? 'mb-1 border-b' : ''}`;

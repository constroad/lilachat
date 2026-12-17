import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CheckCheck, ChevronDown, HandCoins, ListTodo, MessageSquarePlus, NotebookPen, PanelLeftClose, Search, Settings, SquarePen, Star, Users, WalletCards } from 'lucide-react';
import { anyChatUnread, debtChatsOf, unreadChatCount, type FiltroDeChats } from '@lilachat/shared';
import { Avatar } from '../ui/Avatar';
import { ObrixMark } from '../ui/ObrixMark';
import { ThemeToggle } from '../ui/ThemeToggle';
import { ChatRow } from './FilaDeChat';
import { FiltrosDeLaLista } from './FiltrosDeLaLista';
import { buildChatList } from './listaDeChats';
import { DebtsPanel } from './debts/DebtsPanel';
import { useChatListsPanel } from './chatLists/useChatListsPanel';
import type { ChatAction } from './menuDelChat';
import type { ChatSummary } from './types';
import { InstallStrip } from '../pwa/InstallStrip';
import { BirthdayReminderStrip } from '../profile/BirthdayReminderStrip';
import { NowPlayingBar } from './NowPlayingBar';
import { readAllChats, scopeOf } from './readAllChats';
import { ChatListMenu, type ChatListMenuAction } from './ChatListMenu';
import { CollapseButton, LilachatBrandPicture, PhoneBrandButton, PhoneChatsHeading, PhoneListFrame, ProfileButton } from './phoneList/PhoneListHeader';
import { PHONE_LIST_CARD } from './phoneList/phoneListLayout';
import { useBackCloses } from '../pwa/useBackCloses';

/**
 * El panel izquierdo del diseño web (W3a: `w3-web-lista.png`).
 *
 * Recibe TODOS los chats y arma lo visible acá: la principal o «Archivados»,
 * the active chip and the search, with the app's engines (`buildChatList`).
 *
 * Composición, de arriba abajo: cabecera con la marca y el menú, buscador de
 * ancho completo, la lista, y AL PIE una banda fija con mi propio perfil y el
 * engranaje. El pie es parte del panel, no de la lista: si scrolleara con los
 * chats, salir de la cuenta desaparecería en cuanto hubiera diez conversaciones.
 *
 * On a phone (One UI redesign, José 15/12) the brand row and a big «Chats»
 * scroll with the list (`phoneList/`), the ⋮ and my avatar stay pinned at the
 * top right, and the pencil becomes the round button beside the floating bar.
 */
export function ChatList({
  chats,
  selectedChatId,
  query,
  onQueryChange,
  onSelect,
  me,
  onSettings,
  loading,
  onNewChat,
  onNewGroup,
  onAgenda,
  onDestacados,
  onNewBorrador,
  onNewDebt,
  onAccion,
  yo,
  width,
  onCollapse,
  onHome,
  onSpaces,
  phone,
  desk,
  elsewhere = 0,
  jwt,
  onNotice,
  onProfile,
}: {
  chats: ChatSummary[];
  selectedChatId: string | null;
  query: string;
  onQueryChange: (next: string) => void;
  onSelect: (chat: ChatSummary) => void;
  /** The foot with me and «Ajustes»: only without the rail, which carries both (pending 38). */
  me?: { name?: string | null; phone: string };
  onSettings?: () => void;
  loading: boolean;
  onNewChat: () => void;
  onNewGroup: () => void;
  onAgenda: () => void;
  /** Los mensajes que destaqué, de todos los chats (20/10). */
  onDestacados?: () => void;
  onNewBorrador: () => void;
  /** José 10/12: a personal debt is a notes chat of its own (`debts/`). */
  onNewDebt?: () => void;
  onAccion: (chat: ChatSummary, accion: ChatAction) => void;
  /** Mi id: los avisos de la vista previa en segunda persona («Fijaste…»). */
  yo?: string;
  /** Its width when the parent lets you drag it (two panels); without it, the usual widths. */
  width?: number;
  /** Folds the list into a rail (José, 21/10). */
  onCollapse?: () => void;
  /** The logo: back to the list with no chat open. */
  onHome?: () => void;
  /** «Cambiar de espacio» (E1, design `e1-06`): the arrow next to the name, like the app's header. */
  onSpaces?: () => void;
  /** One column, like the APK (José 06/11): the title opens the switcher. */
  phone?: boolean;
  /** The desk with its rail (One UI batch 3): the phone's look, beside the rail, without the floating bar. */
  desk?: boolean;
  /** Chats with something new in a space: a phone has no rail to show them. */
  elsewhere?: number;
  /** The session, for my lists of chats (pending 45). */
  jwt: string;
  /** Says what failed («Leer todo»). */
  onNotice?: (text: string) => void;
  /** Phone: my avatar at the top right opens Ajustes (José 15/12: Ajustes left the bottom bar). */
  onProfile?: () => void;
}) {
  const oneUi = Boolean(phone || desk);
  const [filtro, setFiltro] = useState<FiltroDeChats>('todos');
  const [verArchivados, setVerArchivados] = useState(false);
  useBackCloses(Boolean(query), () => onQueryChange(''));
  useBackCloses(verArchivados, () => setVerArchivados(false));
  const debtsShown = filtro === 'deudas' && !query.trim() && !verArchivados && onNewDebt;
  const myLists = useChatListsPanel({ jwt, chats, filter: filtro, onFilter: setFiltro });
  const shown = useMemo(() => buildChatList({ chats, filtro, texto: query, verArchivados, lista: myLists.activeChatIds }), [chats, filtro, query, verArchivados, myLists.activeChatIds]);
  const onRowAction = (chat: ChatSummary, accion: ChatAction) => (accion === 'lista' ? myLists.openAddTo(chat) : onAccion(chat, accion));
  // Se archivó el último: «Archivados» vacío no tiene salida útil, se vuelve a la principal.
  useEffect(() => {
    if (verArchivados && shown.archivados.total === 0) setVerArchivados(false);
  }, [verArchivados, shown.archivados.total]);
  const openDebt = (chatId: string) => {
    const chat = chats.find((one) => one.id === chatId);
    if (chat) onSelect(chat);
  };

  const readAll = async () => {
    if (!(await readAllChats(jwt, scopeOf(chats)))) onNotice?.('No se pudo marcar todo como leído. Revisa tu conexión.');
  };

  const acciones: ChatListMenuAction[] = [
    { id: 'nuevo-chat', label: 'Nuevo chat', icon: MessageSquarePlus, run: onNewChat },
    { id: 'nuevo-grupo', label: 'Nuevo grupo', icon: Users, run: onNewGroup },
    { id: 'nuevo-borrador', label: 'Nuevo borrador', icon: NotebookPen, run: onNewBorrador },
    ...(onNewDebt ? [{ id: 'nueva-deuda', label: 'Nueva deuda', icon: HandCoins, run: onNewDebt }] : []),
    { id: 'agenda', label: 'Pendientes y encuestas', icon: ListTodo, run: onAgenda },
    ...(onNewDebt ? [{ id: 'deudas', label: 'Deudas', icon: WalletCards, run: () => setFiltro('deudas') }] : []),
    ...(onDestacados ? [{ id: 'destacados', label: 'Mensajes destacados', icon: Star, run: onDestacados }] : []),
    ...(anyChatUnread(chats) ? [{ id: 'leer-todo', label: 'Leer todo', icon: CheckCheck, run: () => void readAll() }] : []),
  ];

  const rows = shown.visibles.map((chat) => (
    <ChatRow key={chat.id} chat={chat} yo={yo} seleccionado={chat.id === selectedChatId} onSelect={() => onSelect(chat)} onAccion={onRowAction} />
  ));
  const body = (
    <>
      <InstallStrip jwt={jwt} />
      <BirthdayReminderStrip jwt={jwt} userId={yo} />
      <SearchField phone={oneUi} value={query} onChange={onQueryChange} />
      <FiltrosDeLaLista lista={shown} filtro={filtro} onFiltro={setFiltro} verArchivados={verArchivados} onArchivados={setVerArchivados} listas={myLists.lists} onNuevaLista={myLists.openNew} onEditarLista={myLists.openEdit} />
      {myLists.dialogs}
      {phone && !verArchivados && filtro === 'no-leidos' && anyChatUnread(chats) ? <button type="button" data-testid="btn-leer-todo" onClick={() => void readAll()} className="ml-auto block min-h-[36px] px-5 pb-2 text-right text-[13px] font-bold text-primary">Marcar todo como leído</button> : null}
      <div className={oneUi ? '' : 'min-h-0 flex-1 overflow-y-auto'}>
        {debtsShown ? (
          <DebtsPanel jwt={jwt} version={debtChatsOf(chats)} onNew={debtsShown} onOpenChat={openDebt} />
        ) : loading ? (
          <ListSkeleton />
        ) : shown.visibles.length === 0 ? (
          <ListaVacia query={query} filtro={filtro} verArchivados={verArchivados} hayChats={chats.length > 0} onNewChat={onNewChat} />
        ) : oneUi ? (
          <div data-testid="tarjeta-de-chats" className={PHONE_LIST_CARD}>{rows}</div>
        ) : (
          rows
        )}
      </div>
    </>
  );
  const nowPlaying = (
    // A voice note that keeps playing in another chat (backlog 34).
    <NowPlayingBar
      openChatId={selectedChatId}
      onOpen={(chatId) => {
        const chat = chats.find((one) => one.id === chatId);
        if (chat) onSelect(chat);
      }}
    />
  );

  return (
    <aside
      data-testid="panel-lista"
      className={`flex h-full w-full min-w-0 flex-col bg-list ${width ? 'shrink-0' : 'border-r border-outline/15 md:w-[340px] md:shrink-0 lg:w-[400px]'}`}
      style={width ? { width } : undefined}
    >
      {oneUi ? (
        <>
          {nowPlaying}
          <PhoneListFrame desk={desk} actions={<>{onCollapse ? <CollapseButton onCollapse={onCollapse} /> : null}{/* A phone makes things from the pencil, as the APK (José 17/12). */}{desk ? <ChatListMenu actions={acciones} /> : null}{me ? <ProfileButton me={me} onClick={onProfile} /> : null}</>}>
            <PhoneChatsHeading unread={unreadChatCount(chats)} brand={<PhoneBrandButton testId="btn-espacios" picture={desk ? undefined : <LilachatBrandPicture />} name="Obrix" elsewhere={elsewhere} onClick={onSpaces} />} />
            {body}
          </PhoneListFrame>
        </>
      ) : (
        <>
          <DeskHeader onHome={onHome} onSpaces={onSpaces} onNewChat={onNewChat} onCollapse={onCollapse} menu={<ChatListMenu actions={acciones} />} />
          {nowPlaying}
          {body}
        </>
      )}

      {me && onSettings && !phone ? (
      <footer className="flex items-center gap-3 border-t border-outline/15 bg-primary/5 px-4 py-3">
        <Avatar name={me.name ?? me.phone} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{me.name ?? me.phone}</p>
          <p className="text-[11px] text-on-surface-variant">En línea</p>
        </div>
        <button
          type="button"
          data-testid="btn-ajustes"
          aria-label="Ajustes"
          onClick={onSettings}
          className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface"
        >
          <Settings size={18} />
        </button>
      </footer>
      ) : null}
    </aside>
  );
}

/** The desk's header: the logo goes home, the arrow switches space, theme, pencil, fold and ⋮. */
function DeskHeader(props: { onHome?: () => void; onSpaces?: () => void; onNewChat: () => void; onCollapse?: () => void; menu: ReactNode }) {
  return (
    <header className="flex items-center gap-2 px-4 py-3">
      {/* The logo goes home: the chat list with nothing open, like WhatsApp Web (José, 21/10). */}
      <a href="/" data-testid="logo-inicio" aria-label="Ir al inicio" onClick={(event) => { if (!props.onHome) return; event.preventDefault(); props.onHome(); }} className={`flex items-center gap-2 rounded-lg ${props.onSpaces ? '' : 'flex-1'}`}>
        <ObrixMark size={30} draw="opening" />
        <h1 className="text-lg font-extrabold tracking-tight">Obrix</h1>
      </a>
      {props.onSpaces ? (
        <span className="-ml-2 mr-auto flex items-center gap-0.5">
          <button type="button" data-testid="btn-espacios" aria-label="Cambiar de espacio" title="Cambiar de espacio" onClick={props.onSpaces} className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-background">
            <ChevronDown size={18} />
          </button>
        </span>
      ) : null}
      <ThemeToggle />
      <button type="button" data-testid="btn-lapiz-nuevo-chat" aria-label="Nuevo chat" title="Nuevo chat" onClick={props.onNewChat} className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-background">
        <SquarePen size={18} />
      </button>
      {props.onCollapse ? (
        <button type="button" data-testid="btn-plegar-lista" aria-label="Plegar la lista" title="Plegar la lista" onClick={props.onCollapse} className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-background">
          <PanelLeftClose size={18} />
        </button>
      ) : null}
      {props.menu}
    </header>
  );
}

/** The search: a full-width field at the desk, a rounded pill card on a phone (One UI, José 15/12). */
function SearchField(props: { phone?: boolean; value: string; onChange: (next: string) => void }) {
  return (
    <div className="px-3 pb-2">
      <div className={`flex items-center gap-2 rounded-full bg-surface ${props.phone ? 'h-11 px-4' : 'px-3 py-2'}`}>
        <Search size={props.phone ? 18 : 16} className="shrink-0 text-on-surface-variant" />
        <input
          data-testid="buscar-chats"
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          placeholder="Buscar chats"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-on-surface-variant"
        />
      </div>
    </div>
  );
}

/** Skeleton with the row's real geometry: without it the list jumps when the data arrives. */
function ListSkeleton() {
  return (
    <div className="px-3 pt-1" data-testid="lista-cargando">
      {[0, 1, 2].map((index) => (
        <div key={index} className="mb-1 flex items-center gap-3 px-1 py-2.5">
          <div className="h-10 w-10 animate-pulse rounded-full bg-surface-variant" />
          <div className="min-w-0 flex-1">
            <div className="h-3 w-1/2 animate-pulse rounded bg-surface-variant" />
            <div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-surface-variant" />
          </div>
        </div>
      ))}
    </div>
  );
}

const VACIO_DEL_FILTRO: Record<FiltroDeChats, string> = {
  todos: 'Todavía no tienes conversaciones.',
  'no-leidos': 'No tienes chats sin leer.',
  grupos: 'Todavía no estás en ningún grupo.',
  deudas: 'Ninguna deuda en esta lista.',
  borradores: 'No tienes borradores. Créalos desde «Nuevo chat»: son chats contigo, con nombre.',
};

/** Tres vacíos distintos: sin chats, sin coincidencias y sin nada en el filtro. */
function ListaVacia(props: { query: string; filtro: FiltroDeChats; verArchivados: boolean; hayChats: boolean; onNewChat: () => void }) {
  const texto = props.query
    ? 'Ninguna conversación coincide con lo que buscas.'
    : props.verArchivados
      ? 'No hay chats archivados.'
      : props.hayChats
        ? (VACIO_DEL_FILTRO[props.filtro] ?? 'Esta lista no tiene chats. Agrégalos desde el menú de cada chat o con el lápiz.')
        : VACIO_DEL_FILTRO.todos;
  return (
    <div className="px-6 pt-8 text-center">
      <p className="text-sm leading-5 text-on-surface-variant">{texto}</p>
      {/* El vacío sin salida es el que vio José: la lista decía que no hay
          nada y no ofrecía cómo empezar. */}
      {props.query || props.hayChats ? null : (
        <button
          type="button"
          data-testid="btn-empezar-chat"
          onClick={props.onNewChat}
          className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <MessageSquarePlus size={16} /> Empezar un chat
        </button>
      )}
    </div>
  );
}

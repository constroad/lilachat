import { useFunPlayback } from './nudge';
import { useLastSeen } from './useLastSeen';
import { usePresenceStatus } from '../presence/presenceStatus';
import { NotificationsBanner } from '../notify/NotificationsBanner';
import { ConversacionContext } from './contextoDeLaConversacion';
import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Building2, Phone, Search, Video } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import type { AgendaReminder, DirectoryApp, MencionElegida, MencionEnMensaje, WinkId } from '@lilachat/shared';
import { channelLinksOf, chatHasActionPlace, clientHeaderSubtitle, formatUltimaVez, presenceLine, type PresenceStatus, memberCountLabel } from '@lilachat/shared';
import { Composer, type ContextoDelComposer } from './Composer';
import type { ComponentProps } from 'react';
import { CardCommandContext, OpenServiceContext, OrderCardContext, SeesMoneyContext, type CardCommand } from './botBlocks/cardCommand';
import { useChatCommandsWithActions } from './commands/useChatCommands';
import { AppCommandsBar, AppConversationHeader, type AppConversationTab } from '../spaces/apps/AppConversation';
import { ChatHeaderMoreMenu } from './background/ChatHeaderMoreMenu';
import { AppDetail } from '../spaces/apps/AppDetail';
import type { SpaceApps } from '../spaces/apps/useSpaceApps';
import type { Mencionable } from './SugerenciasDeMencion';
import type { TypedCaption } from './EnviarArchivos';
import type { NotaDeVozGrabada } from './useGrabadoraDeVoz';
import { ChatBackdrop, ListaDeMensajes } from './ListaDeMensajes';
import { useWithoutDisappeared } from './useWithoutDisappeared';
import { useWorkPlanWeb, WorkPlanWeb } from './workPlan/WorkPlanWeb';
import { mapDepsOf } from '../spaces/clients/ServiceMapWeb';
import { PendingWeb, TaskDetailWeb, type OpenTask } from './workPlan/WorkListsWeb';
import { ClientAccountWeb } from '../spaces/clients/ClientAccountWeb';
import { CHANNEL_TAB_LABELS, channelTabsFor, checklistHoldsPending, pendingTasks, type ChannelLinks, type ChannelTab, type WorkStage } from '@lilachat/shared';
import { useClientOfChat, useClientsOfChannelSpace } from '../spaces/clients/useSpaceClients';
import { ArchivedClientBanner, ArchivedComposerNote, ClientServices } from '../spaces/clients/ClientChannelParts';
import { useCompactShell } from '../spaces/clients/ServiceShellWeb';
import { ChecklistSegmentsWeb } from './workPlan/ChecklistSegmentsWeb';
import { useClientRecords } from '../spaces/clients/useSpaceClients';
import type { ChatSummary, MensajeEnPantalla } from './types';
import { focusComposerSoon, useNotesView, useWideScreen } from './links/notesView';
import { NotesViewBand, NotesViewSwitch } from './links/NotesViewSwitch';
import { LinksByCategory } from './links/LinksByCategory';

/**
 * El panel derecho: cabecera, mensajes y composer.
 *
 * ONE header. Video call and call work in a 1:1 with a person (José, 21/10);
 * search is still to come: dimmed, and hidden on a narrow screen, where the
 * name needs the width.
 *
 * Los mensajes salen de la base local (W1): `null` es que todavía se está
 * leyendo el disco, no la red.
 */
/**
 * The header pieces a chat brings itself (a Dali prospect, dl-02): its avatar, the line under the name and its own
 * actions, which take the place of a Lilachat call (calling a prospect is the phone's dialer).
 */
export type OwnHeader = { avatar: ReactNode; subtitle: ReactNode; actions: ReactNode };

export function Conversation(props: {
  chat: ChatSummary;
  mensajes: MensajeEnPantalla[] | null;
  yo: string;
  typingName: string | null;
  onBack: () => void;
  onSend: (text: string, menciones?: MencionEnMensaje[]) => void;
  /** En grupos: a quién se puede @mencionar (W2). */
  mencionables?: Mencionable[];
  /** Who can be a report's responsible: the people here, never an app. */
  people?: readonly string[];
  onOutsideMentions?: (people: MencionElegida[]) => void;
  avisoDeMencion?: ReactNode;
  /** Para pedir tarjetas de enlaces al escribir; sin él no se piden. */
  jwtParaEnlaces?: string;
  onNotaDeVoz?: (nota: NotaDeVozGrabada) => void;
  onEscribiendo?: () => void;
  /** Respondiendo o editando (W2): la franja sobre el campo. */
  contexto?: ContextoDelComposer | null;
  onCancelarContexto?: () => void;
  /** The message being replied to: a sticker also quotes it, then the strip closes. */
  replyingTo?: number;
  /** The MSN nudge (backlog 3), only in a 1:1. */
  onNudge?: () => void;
  onWink?: (wink: WinkId) => void;
  /** A 1:1 with a person: voice or video call (José, 21/10). Without it the buttons stay hidden. */
  onCall?: (video: boolean) => void;
  /** The arrow with «Programar llamada» and «Crear enlace de llamada» (pending 42). */
  callExtras?: ReactNode;
  /** A group's call going on: who is in it and «Unirse» (pending 56). */
  callStrip?: ReactNode;
  /** A chat that draws its own header pieces: a Dali prospect (dl-02). */
  ownHeader?: OwnHeader;
  showBack: boolean;
  hayAnteriores: boolean;
  onCargarAnteriores: () => void;
  onReintentar: (clientKey: string) => void;
  onDescartar: (clientKey: string) => void;
  onLeido: (seq: number) => void;
  onCreateEvent: () => void;
  onCreatePoll: () => void;
  /** W3c: el recordatorio del chat. Sin esto (sin permiso o secreto), el «+» no lo ofrece. */
  onCreateReminder?: () => void;
  onCreateChecklist?: () => void;
  /** Editar uno desde su tarjeta (W3c). */
  onEditReminder?: (recordatorio: AgendaReminder) => void;
  onElegirArchivos: (files: File[], typed?: TypedCaption) => void;
  /** José 13/11: files waiting inside the composer. */
  staged?: ComponentProps<typeof Composer>['staged'];
  /** La franja del mensaje fijado (19/10), bajo la cabecera. */
  franja?: ReactNode;
  /** The cards queued over the writing bar (backlog 36). */
  queue?: ReactNode;
  /** Pending 8: why I cannot write here (only admins do), or nothing. */
  sendLock?: string | null;
  /** The thread panel sits beside this one: it runs a card's lines through here. */
  onCardCommand?: (run: CardCommand | null) => void;
  /** Go to a message from outside the list (a record in «Servicios»). */
  onIrA?: (seq: number) => void;
  /** Ir a un mensaje (desde la franja). */
  salto?: { seq: number; vez: number } | null;
  onNoEsta?: () => void;
  /** Opening, still waiting for its newest messages or members (`openReveal.ts`): only the wallpaper shows. */
  revealHeld?: boolean;
  /** A window around an old message (pending 44); `viewId` remounts the list when it opens or closes. */
  ventana?: { hasNewer: boolean; onCargarSiguientes: () => void; onIrAlUltimo: () => void };
  viewId?: number;
  /** Abrir «Info.» del chat (W3b) al tocar su nombre o su foto. */
  onAbrirInfo?: () => void;
  /** A 1:1 with an app (designs e-23/e-26): its head, the «Información» tab and its commands. */
  app?: DirectoryApp;
  spaceName?: string;
  /** The space's apps: its «Información» is the same detail as the directory's, with Ajustes for an admin (pending 99). */
  spaceApps?: SpaceApps;
}) {
  const { chat } = props;
  const [appTab, setAppTab] = useState<AppConversationTab>('messages');
  // Pending 21: a space's channel has «Chat · Checklist»; the checklist takes the place of the messages.
  const isChannel = Boolean(chat.workspaceId && chat.kind === 'group' && !props.app && !chat.encrypted);
  const [channelTab, setChannelTab] = useState<ChannelTab>('chat');
  // An order's card sends to «Servicios» with its message; the panel clears it once it opened the order.
  const [focusSeq, setFocusSeq] = useState<number | null>(null);
  const clearFocus = useCallback(() => setFocusSeq(null), []);
  const openOrderCard = useCallback((seq: number) => {
    setFocusSeq(seq);
    setChannelTab('services');
  }, []);
  // A card's `open: { route: 'service' }` (agentes, 20/11): same jump, by service id instead of a message.
  const [focusServiceId, setFocusServiceId] = useState<string | null>(null);
  const [focusReportId, setFocusReportId] = useState<string | null>(null);
  const clearServiceFocus = useCallback(() => setFocusServiceId(null), []);
  const openService = useCallback((serviceId: string, reportId?: string) => {
    setFocusServiceId(serviceId);
    setFocusReportId(reportId ?? null);
    setChannelTab('services');
  }, []);
  // Pending 21 (design f-03): a client's channel adds «Servicios» and, archived, its banner.
  const client = useClientOfChat(chat.id);
  useClientsOfChannelSpace(props.jwtParaEnlaces, chat.workspaceId, isChannel && !client);
  // José 29/10: Checklist and Pendientes belong to a client's channel only.
  const isClientChannel = isChannel && Boolean(client);
  const workPlan = useWorkPlanWeb(props.jwtParaEnlaces ?? '', chat.id, isClientChannel && Boolean(props.jwtParaEnlaces));
  // José 19/11 (design cc-06): on a phone «Pendientes» lives inside «Checklist» for whoever has the checklist.
  const compact = useCompactShell();
  const hasStages = Boolean(workPlan.stages?.length);
  const tabs = client ? channelTabsFor(client.access, hasStages, compact) : (['chat'] as ChannelTab[]);
  const holdsPending = checklistHoldsPending(client?.access, hasStages, compact);
  // A tab the access no longer gives (an admin just restricted me) falls back to the chat.
  const shownTab = tabs.includes(channelTab) ? channelTab : 'chat';
  // José 19/11: an open service takes the screen on a phone; on a tablet or computer the channel's tabs stay above it.
  const [serviceOpen, setServiceOpen] = useState(false);
  const serviceFull = isClientChannel && shownTab === 'services' && serviceOpen && compact;
  const [openTask, setOpenTask] = useState<OpenTask | null>(null);
  // José 18/11: a notes chat with its links sorted reads as «Chat · Por categoría».
  const [notesView, setNotesView] = useNotesView(chat);
  const wide = useWideScreen();
  const backToWriting = useCallback(() => {
    setNotesView('chat');
    focusComposerSoon();
  }, [setNotesView]);
  const toMessage = (seq: number) => {
    setChannelTab('chat');
    props.onIrA?.(seq);
  };
  useEffect(() => {
    setChannelTab('chat');
  }, [chat.id]);
  useEffect(() => {
    setAppTab('messages');
  }, [chat.id]);
  const [soltando, setSoltando] = useState(false);
  const otherId = chat.kind === 'direct' ? (chat.memberIds.find((id) => id !== props.yo) ?? null) : null;
  const lastSeen = useLastSeen(otherId);
  const otherStatus = usePresenceStatus(otherId);
  // R31/10-B6: what passed its time is not drawn, even before the server sweeps it.
  const visibleMessages = useWithoutDisappeared(props.mensajes);
  const fun = useFunPlayback({ messages: visibleMessages, me: props.yo, chatId: chat.id, muted: Boolean(chat.muted), afterSeq: chat.lastSeq - chat.unread });
  const commands = useChatCommandsWithActions({ jwt: props.jwtParaEnlaces, chatId: chat.id, workspaceId: chat.workspaceId, shareable: chat.kind === 'group', actionPlace: chatHasActionPlace({ workspaceId: chat.workspaceId, isGroup: chat.kind === 'group', appId: chat.appId }) });
  // José 31/10: a link is made in the chat, where its form opens and «Enviar al canal» can post it.
  const links = channelLinksOf(commands.buttons, (row, values) => {
    setChannelTab('chat');
    void commands.appAnswers.runAction(row, values);
  }, mapDepsOf(props.jwtParaEnlaces ?? '', chat.id));
  // Its answer shows over the bar: without a bar (a secret or read-only chat) a card's row stays still.
  const cardCommand = commands.enabled && !chat.encrypted && !props.sendLock ? commands.runCardLine : null;
  const { onCardCommand } = props;
  useEffect(() => {
    onCardCommand?.(cardCommand);
  }, [onCardCommand, cardCommand]);
  return (
    <CardCommandContext.Provider value={cardCommand}>
    <OrderCardContext.Provider value={isClientChannel && tabs.includes('services') ? openOrderCard : null}>
    <OpenServiceContext.Provider value={isClientChannel && tabs.includes('services') ? openService : null}>
    <SeesMoneyContext.Provider value={Boolean(client?.access?.money)}>
    <section
      data-testid="panel-conversacion"
      className="relative flex h-full min-w-0 flex-1 flex-col"
      onDragOver={(evento) => {
        if (!evento.dataTransfer.types.includes('Files')) return;
        evento.preventDefault();
        setSoltando(true);
      }}
      onDragLeave={(evento) => {
        if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) setSoltando(false);
      }}
      onDrop={(evento) => {
        evento.preventDefault();
        setSoltando(false);
        const soltados = [...evento.dataTransfer.files];
        if (soltados.length) props.onElegirArchivos(soltados);
      }}
    >
      {soltando ? (
        <div data-testid="zona-soltar" className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-primary bg-surface/90 text-sm font-semibold text-primary">
          Suelta para enviar
        </div>
      ) : null}
      {fun.overlay}
      {serviceFull ? null : props.app ? (
        <AppConversationHeader app={props.app} tab={appTab} onTab={setAppTab} showBack={props.showBack} onBack={props.onBack} />
      ) : (
        <CabeceraDeLaConversacion chat={chat} isClient={Boolean(client)} own={props.ownHeader} typingName={props.typingName} showBack={props.showBack} onBack={props.onBack} onAbrirInfo={props.onAbrirInfo} lastSeen={lastSeen} status={otherStatus} onCall={props.onCall} callExtras={props.callExtras} jwt={props.jwtParaEnlaces} center={wide ? <NotesViewSwitch chat={chat} view={notesView} onView={setNotesView} inHeader /> : null} />
      )}
      {wide || props.app ? null : <NotesViewBand chat={chat} view={notesView} onView={setNotesView} />}
      {props.callStrip}
      {isClientChannel && client && !serviceFull ? <ChannelTabs tabs={tabs} tab={shownTab} onTab={setChannelTab} counter={checklistBadge(workPlan, holdsPending)} services={client.services.length} overdue={Boolean(workPlan.summary?.overdue)} overdueOn={holdsPending ? 'checklist' : 'pending'} /> : null}
      {isClientChannel && client && !serviceFull ? <ArchivedClientBanner client={client} /> : null}
      {openTask && workPlan.stages ? <TaskDetailWeb open={openTask} admin={Boolean(client?.access?.admin)} stages={workPlan.stages} onChanged={() => void workPlan.reload()} onOpenMessage={toMessage} onClose={() => setOpenTask(null)} /> : null}
      {isClientChannel && shownTab === 'pending' ? (
        <PendingWeb stages={workPlan.stages ?? []} admin={Boolean(client?.access?.admin)} onOpen={setOpenTask} onChanged={() => void workPlan.reload()} />
      ) : isClientChannel && shownTab === 'checklist' ? (
        holdsPending ? <ChecklistSegmentsWeb plan={workPlan} admin={Boolean(client?.access?.admin)} onOpenTask={setOpenTask} onChanged={() => void workPlan.reload()} /> : <WorkPlanWeb plan={workPlan} onOpenTask={setOpenTask} />
      ) : isClientChannel && client && shownTab === 'account' && props.jwtParaEnlaces && chat.workspaceId ? (
        <ClientAccountWeb target={{ jwt: props.jwtParaEnlaces, spaceId: chat.workspaceId, clientId: client.id }} services={client.services} />
      ) : isClientChannel && client && shownTab === 'services' ? (
        <ClientServicesPanel people={props.people ?? []} client={client} jwt={props.jwtParaEnlaces} spaceId={chat.workspaceId} links={links} focusSeq={focusSeq} onFocused={clearFocus} focusServiceId={focusServiceId} focusReportId={focusReportId} onServiceFocused={clearServiceFocus} onServiceOpen={setServiceOpen} />
      ) : props.app && appTab === 'info' ? (
        <div data-testid="informacion-app" className="min-h-0 flex-1 overflow-y-auto bg-background p-4 md:p-8">
          <div className="mx-auto max-w-3xl">
            <AppDetail
              key={props.app.appId}
              app={props.app}
              jwt={props.jwtParaEnlaces ?? ''}
              spaceId={props.jwtParaEnlaces ? (chat.workspaceId ?? null) : null}
              spaceName={props.spaceName ?? ''}
              admin={props.spaceApps?.directory?.canInstall ?? false}
              uninstalling={props.spaceApps?.uninstallingId === props.app.appId}
              onMessage={() => setAppTab('messages')}
              onInstall={() => props.app && props.spaceApps?.install(props.app)}
              onUninstall={props.spaceApps?.directory?.canInstall ? () => props.app && props.spaceApps?.uninstall(props.app) : undefined}
              onChannelsChanged={props.spaceApps?.refresh}
            />
          </div>
        </div>
      ) : notesView === 'categories' && props.jwtParaEnlaces ? (
        <LinksByCategory jwt={props.jwtParaEnlaces} chatId={chat.id} onCompose={backToWriting} />
      ) : (
      <>
      <BannerWithSession />
      {props.franja}
      {props.revealHeld && !visibleMessages?.length ? (
        <ChatBackdrop />
      ) : visibleMessages === null ? (
        <EsqueletoDeMensajes />
      ) : visibleMessages.length === 0 ? (
        <p className="min-h-0 flex-1 pt-10 text-center text-sm text-on-surface-variant">Todavía no hay mensajes. Escribe el primero.</p>
      ) : (
        <ListaDeMensajes
          key={`${chat.id}-${props.viewId ?? 0}`}
          chat={chat}
          mensajes={visibleMessages}
          yo={props.yo}
          escribiendo={Boolean(props.typingName)}
          hayAnteriores={props.hayAnteriores}
          onCargarAnteriores={props.onCargarAnteriores}
          onReintentar={props.onReintentar}
          onDescartar={props.onDescartar}
          onLeido={props.onLeido}
          salto={props.salto}
          onNoEsta={props.onNoEsta}
          ventana={props.ventana}
          hidden={props.revealHeld}
        />
      )}
      {serviceFull ? null : chat.encrypted ? (
        // La web no tiene sobre propio todavía (§54.4): escribir acá saldría en claro.
        <p data-testid="aviso-chat-secreto" className="border-t border-outline/15 bg-surface px-4 py-4 text-center text-[13px] text-on-surface-variant">
          Este chat secreto se lee y se escribe en tu teléfono.
        </p>
      ) : (
      <>
      {props.queue}
      {props.app ? <AppCommandsBar commands={props.app.commands} /> : null}
      {isChannel && client ? <ArchivedComposerNote client={client} /> : null}
      {props.sendLock ? (
        <p data-testid="solo-admins-escriben" className="border-t border-outline/15 bg-surface px-4 py-4 text-center text-[13px] text-on-surface-variant">{props.sendLock}</p>
      ) : (
      <Composer
        chatId={chat.id}
        onSend={props.onSend}
        onCreateEvent={props.onCreateEvent}
        onCreatePoll={props.onCreatePoll}
        onCreateReminder={props.onCreateReminder}
        onCreateChecklist={props.onCreateChecklist}
        onNudge={props.onNudge}
        onWink={props.onWink}
        recipient={chat.name ?? chat.phone}
        where={isChannel && chat.name ? `#${chat.name}` : undefined}
        onElegirArchivos={props.onElegirArchivos}
        staged={props.staged}
        contexto={props.contexto}
        onCancelarContexto={props.onCancelarContexto}
        mencionables={props.mencionables}
        onOutsideMentions={props.onOutsideMentions}
        avisoDeMencion={props.avisoDeMencion}
        jwtParaEnlaces={props.jwtParaEnlaces}
        onNotaDeVoz={props.onNotaDeVoz}
        onEscribiendo={props.onEscribiendo}
        commands={commands.enabled ? commands : undefined}
        stickers={props.jwtParaEnlaces ? { jwt: props.jwtParaEnlaces, me: props.yo, chatId: chat.id, chatName: chat.name ?? chat.phone ?? '', replyToSeq: props.replyingTo, onSent: props.replyingTo ? props.onCancelarContexto : undefined } : undefined}
      />
      )}
      </>
      )}
      </>
      )}
    </section>
    </SeesMoneyContext.Provider>
    </OpenServiceContext.Provider>
    </OrderCardContext.Provider>
    </CardCommandContext.Provider>
  );
}

/** The line under a chat's name: who is typing, or what the chat is. */
function statusLineOf(props: { chat: ChatSummary; typingName: string | null; isClient?: boolean; lastSeen?: string; status?: PresenceStatus }): string | null {
  const { chat, typingName } = props;
  if (typingName) return chat.kind === 'group' ? `${typingName} está escribiendo…` : 'Escribiendo…';
  if (chat.kind === 'notas') return 'Solo tú lo ves';
  if (props.isClient) return clientHeaderSubtitle(chat.memberIds.length);
  if (chat.kind === 'group') return memberCountLabel(chat.memberIds.length) || ' ';
  if (chat.online) return presenceLine({ online: true, status: props.status });
  return props.lastSeen ? formatUltimaVez(props.lastSeen) : ' ';
}

type HeaderProps = { chat: ChatSummary; /** A client's channel (design f-03): the building and «Cliente · N miembros», not «#». */ isClient?: boolean; /** Its own avatar, line and actions, and no «#» either. */ own?: OwnHeader; typingName: string | null; showBack: boolean; onBack: () => void; onAbrirInfo?: () => void; /** The other's «últ. vez» in a 1:1, like the app. */ lastSeen?: string; /** «Ausente» or «Ocupado» (pending 15). */ status?: PresenceStatus; onCall?: (video: boolean) => void; callExtras?: ReactNode; /** «Chat · Por categoría» of a notes chat on a computer (nl-01). */ center?: ReactNode; /** The ⋮ with «Fondo del chat» (José 15/12). */ jwt?: string };

/** A channel of a space reads as Slack's («#planta-web»); a client's channel or a chat with its own header, without «#». */
function headerTitleOf(chat: ChatSummary, plain: boolean): string {
  if (chat.channel && !plain) return `#${chat.name ?? ''}`;
  return chat.name ?? chat.phone ?? 'Conversación';
}

function CabeceraDeLaConversacion(props: HeaderProps) {
  const { chat, typingName } = props;
  const title = headerTitleOf(chat, Boolean(props.isClient || props.own));
  // A phone header with its own actions (a prospect: call and ficha) gives the name the room of a tighter spacing.
  const tight = Boolean(props.own) && props.showBack;
  return (
    <header className={`relative z-10 flex items-center border-b border-outline/15 bg-surface py-3 shadow-sm ${tight ? 'gap-2 px-2' : 'gap-3 px-4'}`}>
      {props.showBack ? (
        <button type="button" data-testid="btn-volver" aria-label="Volver" onClick={props.onBack} className="grid h-11 w-11 place-items-center rounded-full text-on-surface-variant hover:bg-surface">
          <ArrowLeft size={20} />
        </button>
      ) : null}
      {/* Nombre y foto abren «Info.» (W3b), como en WhatsApp Web. */}
      <button type="button" data-testid="btn-info-del-chat" aria-label={`Info. de ${title}`} onClick={props.onAbrirInfo} className={`flex min-w-0 flex-1 items-center rounded-lg text-left ${tight ? 'gap-2.5' : 'gap-3'}`}>
        <HeaderAvatar {...props} title={title} />
        <div className="min-w-0 flex-1">
          {/* José 27/11: one line cut with «…», like WhatsApp (it replaces the 2 lines of 20/11). */}
          <h2 data-testid="titulo-del-chat" className="truncate text-base font-bold leading-tight">{title}</h2>
          <HeaderLine {...props} />
        </div>
      </button>
      {props.center}
      {props.own ? <div className="flex shrink-0 items-center gap-1.5">{props.own.actions}</div> : <CallButtons onCall={props.onCall} callExtras={props.callExtras} />}
      <div className="hidden items-center gap-1 text-on-surface-variant/40 sm:flex">
        <span className="grid h-9 w-9 place-items-center" title="Buscar (próximamente)">
          <Search size={18} />
        </span>
      </div>
      {props.jwt ? <ChatHeaderMoreMenu jwt={props.jwt} /> : null}
    </header>
  );
}

function HeaderAvatar(props: HeaderProps & { title: string }) {
  if (props.own) return <>{props.own.avatar}</>;
  if (props.isClient) return <span data-testid="cabecera-cliente" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-outline/15 bg-surface"><Building2 size={20} className="text-on-surface-variant" /></span>;
  return <Avatar name={props.title} kind={props.chat.kind} online={props.chat.online} foto={props.chat.avatarUrl} />;
}

/** The line under the name never disappears when nobody types: if its height changed, the header would jump with each key. */
function HeaderLine(props: HeaderProps) {
  if (props.own && !props.typingName) return <div data-testid="estado-chat" className="flex min-w-0 items-center gap-1.5 text-[13px] text-on-surface-variant">{props.own.subtitle}</div>;
  return <p data-testid="estado-chat" className={`truncate text-[13px] ${props.typingName ? 'text-primary' : 'text-on-surface-variant'}`}>{statusLineOf(props)}</p>;
}

/** A 1:1 with a person: voice or video call (José, 21/10), with «Programar llamada» behind the arrow. */
function CallButtons({ onCall, callExtras }: { onCall?: (video: boolean) => void; callExtras?: ReactNode }) {
  if (!onCall) return null;
  return (
    <div className="flex items-center gap-1 text-on-surface-variant">
      <button type="button" data-testid="btn-videollamada" aria-label="Videollamada" title="Videollamada" onClick={() => onCall(true)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface">
        <Video size={18} />
      </button>
      <button type="button" data-testid="btn-llamada" aria-label="Llamada" title="Llamada" onClick={() => onCall(false)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface">
        <Phone size={18} />
      </button>
      {callExtras}
    </div>
  );
}

function EsqueletoDeMensajes() {
  return (
    <div data-testid="mensajes-cargando" className="min-h-0 flex-1 space-y-3 px-4 py-4">
      {[0, 1, 2].map((indice) => (
        <div key={indice} className={`h-10 animate-pulse rounded-xl bg-surface ${indice % 2 ? 'ml-auto w-1/3' : 'w-1/2'}`} />
      ))}
    </div>
  );
}

/** The notifications banner needs the session's token, which lives in the conversation's context. */
function BannerWithSession() {
  const context = useContext(ConversacionContext);
  return context ? <NotificationsBanner jwt={context.jwt} /> : null;
}

/** «Servicios» asks for its records only while it is open. */
function ClientServicesPanel(props: { people: readonly string[]; client: NonNullable<ReturnType<typeof useClientOfChat>>; jwt?: string; spaceId?: string; links: ChannelLinks; focusSeq: number | null; onFocused: () => void; focusServiceId: string | null; focusReportId: string | null; onServiceFocused: () => void; onServiceOpen: (open: boolean) => void }) {
  const records = useClientRecords(props.jwt, props.spaceId, props.client.id);
  // One target per channel: the screens under it ask Portal again when it changes, not at every message.
  const { jwt, spaceId } = props;
  const clientId = props.client.id;
  const target = useMemo(() => (jwt && spaceId ? { jwt, spaceId, clientId } : null), [jwt, spaceId, clientId]);
  return <ClientServices people={props.people} client={props.client} records={records} focusSeq={props.focusSeq} onFocused={props.onFocused} focusServiceId={props.focusServiceId} focusReportId={props.focusReportId} onServiceFocused={props.onServiceFocused} target={target} links={props.links} onServiceOpen={props.onServiceOpen} />;
}

/**
 * A client's channel (designs f-03 and e2-17), in José's order of 30/10 night:
 * Chat · Cuenta · Servicios · Checklist · Pendientes. Cuenta only
 * for whoever sees money; a restricted member only gets the tabs an admin picked.
 */
/** The checklist's badge: «done/total», or on a phone the open tasks it holds. */
const checklistBadge = (plan: { stages: readonly WorkStage[] | null; summary: { done: number; total: number } | null }, holdsPending: boolean): string | null => {
  if (holdsPending) return String(pendingTasks(plan.stages ?? [], new Date()).length || '') || null;
  return plan.summary?.total ? `${plan.summary.done}/${plan.summary.total}` : null;
};

function ChannelTabs(props: { tabs: ChannelTab[]; tab: ChannelTab; onTab: (tab: ChannelTab) => void; counter: string | null; services: number; overdue: boolean; /** Where the red dot of overdue tasks goes. */ overdueOn: ChannelTab }) {
  const badges: Partial<Record<ChannelTab, string | null>> = { services: props.services ? String(props.services) : null, checklist: props.counter };
  return (
    <div role="tablist" className="flex gap-6 overflow-x-auto border-b border-outline/15 bg-surface px-4">
      {props.tabs.map((key) => (
        <button key={key} type="button" role="tab" aria-selected={props.tab === key} data-testid={`pestana-canal-${key}`} onClick={() => props.onTab(key)} className={`flex min-h-[40px] shrink-0 items-center gap-1.5 border-b-2 text-sm ${props.tab === key ? 'border-primary font-semibold text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface'}`}>
          {CHANNEL_TAB_LABELS[key]}
          {badges[key] ? <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-bold text-primary">{badges[key]}</span> : null}
          {key === props.overdueOn && props.overdue ? <span data-testid={`pestana-canal-${key}-vencidos`} className="h-2 w-2 rounded-full bg-error" /> : null}
        </button>
      ))}
    </div>
  );
}

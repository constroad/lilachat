import { VoiceLight } from './voice/VoiceLight';
import type { Typist } from './typing/TypingRow';
import { useFunPlayback } from './nudge';
import { useLastSeen } from './useLastSeen';
import { usePresenceStatus } from '../presence/presenceStatus';
import { NotificationsBanner } from '../notify/NotificationsBanner';
import { ConversacionContext } from './contextoDeLaConversacion';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Phone, Search, Video } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import type { AgendaReminder, DirectoryApp, MencionElegida, MencionEnMensaje, SharedLocation, WinkId } from '@lilachat/shared';
import { channelLinksOf, isAssistantCommand, chatHasActionPlace, clientHeaderSubtitle, formatUltimaVez, presenceLine, type PresenceStatus, memberCountLabel } from '@lilachat/shared';
import { Composer, type ContextoDelComposer } from './Composer';
import type { ComponentProps } from 'react';
import { CardCommandContext, OpenServiceContext, OrderCardContext, SeesMoneyContext, type CardCommand } from './botBlocks/cardCommand';
import { useChatCommandsWithActions } from './commands/useChatCommands';
import { useLilaChat } from './voice/dictate';
import { AppCommandsBar, AppConversationHeader, type AppConversationTab } from '../spaces/apps/AppConversation';
import { ChatHeaderMoreMenu } from './background/ChatHeaderMoreMenu';
import { AppDetail } from '../spaces/apps/AppDetail';
import type { SpaceApps } from '../spaces/apps/useSpaceApps';
import type { Mencionable } from './SugerenciasDeMencion';
import type { TypedCaption } from './EnviarArchivos';
import type { NotaDeVozGrabada } from './useGrabadoraDeVoz';
import { ChatBackdrop, ListaDeMensajes, useChatBackgroundStyle } from './ListaDeMensajes';
import { screensMoveTogether } from './motion/screenMove';
import { noteChatClosed } from './lastChatClosed';
import { ChannelTile, ClientTile } from '../ui/ChannelTile';
import { avatarToneOf, catchUpCount } from '@lilachat/shared';
import { useWithoutDisappeared } from './useWithoutDisappeared';
import { useWorkPlanWeb, WorkPlanWeb } from './workPlan/WorkPlanWeb';
import { mapDepsOf } from '../spaces/clients/ServiceMapWeb';
import { PendingWeb, TaskDetailWeb, type OpenTask } from './workPlan/WorkListsWeb';
import { ClientAccountWeb } from '../spaces/clients/ClientAccountWeb';
import { channelTabsFor, checklistHoldsPending, hasWhatsappGroup, pendingTasks, withThreadMessages, type ChannelLinks, type ChannelTab, type WorkStage } from '@lilachat/shared';
import { useClientWhatsapp } from '../spaces/clients/whatsapp/clientWhatsappStore';
import { ClientWhatsappTab, WhatsappOfferBanner } from '../spaces/clients/whatsapp/ClientWhatsappWeb';
import { useWhatsappAsk } from '../spaces/clients/whatsapp/useWhatsappAsk';
import { WhatsappMarksContext, type WhatsappMarksValue } from '../spaces/clients/whatsapp/WhatsappMarkChipWeb';
import { FloatingNotice } from '../ui/FloatingNotice';
import { useClientOfChat, useClientsOfChannelSpace } from '../spaces/clients/useSpaceClients';
import { ArchivedClientBanner, ArchivedComposerNote, ClientServices } from '../spaces/clients/ClientChannelParts';
import { useCompactShell } from '../spaces/clients/ServiceShellWeb';
import { ChecklistSegmentsWeb } from './workPlan/ChecklistSegmentsWeb';
import { ChannelTabs } from '../spaces/clients/ChannelTabsWeb';
import { useClientRecords } from '../spaces/clients/useSpaceClients';
import type { ChatSummary, MensajeEnPantalla } from './types';
import { showsLinkSorting } from './links/linksChat';
import { LinksHeaderButton } from './links/LinksHeaderButton';
import { LinksPage } from './links/LinksPage';
import { HEADER_ICON, HEADER_ICONS } from './headerIcon';
import { useBackCloses } from '../pwa/useBackCloses';
import { CatchUpBanner } from './CatchUpBanner';
import { useUnreadAtOpen } from './unreadDividerView';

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
  /** Whoever writes, with their face, for the row at the end of the list (José 17/12). */
  typist?: Typist | null;
  onBack: () => void;
  onSend: (text: string, menciones?: MencionEnMensaje[]) => void;
  /** «Enviar ubicación» into the queue (José 18/12). */
  onShareLocation?: (location: SharedLocation) => Promise<void>;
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
  /** The thread open beside it (José 25/12): «Enviar al grupo de WhatsApp» from it finds its root and replies. */
  thread?: { root: MensajeEnPantalla | null; replies: readonly MensajeEnPantalla[] };
  /** The WhatsApp marks and menu offer, for the thread panel, which lives outside this tree. */
  onWhatsappMarks?: (marks: WhatsappMarksValue | null) => void;
}) {
  const { chat } = props;
  const unreadAtOpen = useUnreadAtOpen(chat.id, chat.unread);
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
  useClientsOfChannelSpace(props.jwtParaEnlaces, chat.workspaceId, isChannel && !client, props.yo);
  // José 29/10: Checklist and Pendientes belong to a client's channel only.
  const isClientChannel = isChannel && Boolean(client);
  const workPlan = useWorkPlanWeb(props.jwtParaEnlaces ?? '', chat.id, isClientChannel && Boolean(props.jwtParaEnlaces));
  // José 19/11 (design cc-06): on a phone «Pendientes» lives inside «Checklist» for whoever has the checklist.
  const compact = useCompactShell();
  const hasStages = Boolean(workPlan.stages?.length);
  // José 23/12: the client's WhatsApp group — its tab and the banner that offers the channel's new photos and videos.
  const hasWhatsapp = isClientChannel && client ? hasWhatsappGroup(client) : false;
  // Only a space's admin sees any of it (José 23/12): nobody else even asks (the server answers them 403).
  const whatsappTarget = hasWhatsapp && client?.access?.admin && props.jwtParaEnlaces && chat.workspaceId ? { jwt: props.jwtParaEnlaces, spaceId: chat.workspaceId, clientId: client.id } : null;
  const lastMediaSeq = props.mensajes?.reduce((last, one) => (one.kind === 'image' || one.kind === 'video' || one.kind === 'file' ? Math.max(last, one.seq) : last), 0);
  const whatsapp = useClientWhatsapp(whatsappTarget, chat.id, lastMediaSeq);
  const tabs = client ? channelTabsFor(client.access, hasStages, compact, hasWhatsapp) : (['chat'] as ChannelTab[]);
  const holdsPending = checklistHoldsPending(client?.access, hasStages, compact);
  // A tab the access no longer gives (an admin just restricted me) falls back to the chat.
  const shownTab = tabs.includes(channelTab) ? channelTab : 'chat';
  // As in the app: from a channel's tab, Back goes to the chat.
  useBackCloses(shownTab !== 'chat', () => setChannelTab('chat'));
  // José 19/11: an open service takes the screen on a phone; on a tablet or computer the channel's tabs stay above it.
  const [serviceOpen, setServiceOpen] = useState(false);
  const serviceFull = isClientChannel && shownTab === 'services' && serviceOpen && compact;
  const [openTask, setOpenTask] = useState<OpenTask | null>(null);
  // José 16/12: the bookmarks of a chat with categories open the page «Enlaces» over the conversation, which stays under it.
  const [linksOpen, setLinksOpen] = useState(false);
  const closeLinks = useCallback(() => setLinksOpen(false), []);
  const linksJwt = showsLinkSorting(chat) && !props.app ? props.jwtParaEnlaces : undefined;
  const toMessage = (seq: number) => {
    setChannelTab('chat');
    props.onIrA?.(seq);
  };
  useEffect(() => {
    setChannelTab('chat');
  }, [chat.id]);
  const sortsLinks = Boolean(linksJwt);
  useEffect(() => {
    setLinksOpen(false);
  }, [chat.id, sortsLinks]);
  useEffect(() => {
    setAppTab('messages');
  }, [chat.id]);
  const [soltando, setSoltando] = useState(false);
  const [entersAlone] = useState(() => !screensMoveTogether());
  const wallpaper = useChatBackgroundStyle();
  // On a phone the list mounts right after this closes: it slides back in (`listEntersBack`).
  useLayoutEffect(() => () => noteChatClosed(performance.now()), []);
  const otherId = chat.kind === 'direct' ? (chat.memberIds.find((id) => id !== props.yo) ?? null) : null;
  const lastSeen = useLastSeen(otherId);
  const otherStatus = usePresenceStatus(otherId);
  // R31/10-B6: what passed its time is not drawn, even before the server sweeps it.
  const visibleMessages = useWithoutDisappeared(props.mensajes);
  // José 23/12: the banner's ask set, the pill, each photo's chip and its menu item — only for an admin (the GET answers only them).
  const threadRoot = props.thread?.root;
  const threadReplies = props.thread?.replies;
  const askMessages = useMemo(() => (visibleMessages ? withThreadMessages(visibleMessages, threadRoot, threadReplies) : null), [visibleMessages, threadRoot, threadReplies]);
  const whatsappAsk = useWhatsappAsk({ view: whatsapp.view, target: whatsappTarget, chatId: chat.id, messages: askMessages, reload: whatsapp.reload });
  const whatsappGroupName = whatsappTarget ? whatsappAsk.choice?.group.name : undefined;
  const { marks: whatsappMarkMap, offerFor: whatsappOfferFor, openBotFile: whatsappBotFile } = whatsappAsk;
  const whatsappMarks = useMemo<WhatsappMarksValue | null>(
    () => (whatsappGroupName ? { marks: whatsappMarkMap, groupName: whatsappGroupName, offerFor: whatsappOfferFor, sendBotFile: whatsappBotFile } : null),
    [whatsappGroupName, whatsappMarkMap, whatsappOfferFor, whatsappBotFile]
  );
  const { onWhatsappMarks } = props;
  useEffect(() => {
    onWhatsappMarks?.(whatsappMarks);
    return () => onWhatsappMarks?.(null);
  }, [onWhatsappMarks, whatsappMarks]);
  const sendPendingFromTab = (seqs: number[], message?: string) => {
    setChannelTab('chat');
    whatsappAsk.open(seqs, message);
  };
  const fun = useFunPlayback({ messages: visibleMessages, me: props.yo, chatId: chat.id, muted: Boolean(chat.muted), afterSeq: chat.lastSeq - chat.unread });
  // One's own chat with the space's Lila (José 17/12): a plain line goes to her, and the mic talks with her.
  const ownLila = useLilaChat(props.jwtParaEnlaces, chat.workspaceId);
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
      // The header folds with this conversation's scroll (CHAT-MOTION b, `motion/headerFold`).
      data-chat-fold
      // One UI (José 15/12): the conversation comes in from the right when it opens (`oneui-chat-push`, index.css).
      // The browser may be sliding both screens itself (`motion/screenMove`).
      className={`${entersAlone ? 'oneui-chat-push' : ''} relative flex h-full min-w-0 flex-1 flex-col`}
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
        <CabeceraDeLaConversacion chat={chat} isClient={Boolean(client)} own={props.ownHeader} typingName={props.typingName} showBack={props.showBack} onBack={props.onBack} onAbrirInfo={props.onAbrirInfo} lastSeen={lastSeen} status={otherStatus} onCall={props.onCall} callExtras={props.callExtras} jwt={props.jwtParaEnlaces} links={linksJwt ? <LinksHeaderButton jwt={linksJwt} chatId={chat.id} userId={props.yo} onOpen={() => setLinksOpen(true)} /> : null} />
      )}
      {props.callStrip}
      {isClientChannel && client && !serviceFull ? <ChannelTabs tabs={tabs} tab={shownTab} onTab={setChannelTab} counter={checklistBadge(workPlan, holdsPending)} services={client.services.length} overdue={Boolean(workPlan.summary?.overdue)} overdueOn={holdsPending ? 'checklist' : 'pending'} /> : null}
      {isClientChannel && client && !serviceFull ? <ArchivedClientBanner client={client} /> : null}
      {openTask && workPlan.stages ? <TaskDetailWeb open={openTask} admin={Boolean(client?.access?.admin)} stages={workPlan.stages} onChanged={() => void workPlan.reload()} onOpenMessage={toMessage} onClose={() => setOpenTask(null)} /> : null}
      {isClientChannel && shownTab === 'pending' ? (
        <PendingWeb stages={workPlan.stages ?? []} admin={Boolean(client?.access?.admin)} onOpen={setOpenTask} onChanged={() => void workPlan.reload()} />
      ) : isClientChannel && shownTab === 'checklist' ? (
        holdsPending ? <ChecklistSegmentsWeb plan={workPlan} admin={Boolean(client?.access?.admin)} onOpenTask={setOpenTask} onChanged={() => void workPlan.reload()} /> : <WorkPlanWeb plan={workPlan} onOpenTask={setOpenTask} />
      ) : isClientChannel && client && shownTab === 'account' && props.jwtParaEnlaces && chat.workspaceId ? (
        <ClientAccountWeb target={{ jwt: props.jwtParaEnlaces, spaceId: chat.workspaceId, clientId: client.id }} services={client.services} chatId={chat.id} />
      ) : isClientChannel && client && shownTab === 'whatsapp' ? (
        <ClientWhatsappTab view={whatsapp.view} target={whatsappTarget} chatId={chat.id} bySeq={whatsappAsk.bySeq} onChanged={() => void whatsapp.reload()} onSendPending={sendPendingFromTab} />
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
      ) : (
      // One UI (José 15/12): the wallpaper goes behind the messages AND the floating bar, as in the prototype.
      <div data-testid="fondo-de-la-conversacion" className="relative isolate flex min-h-0 flex-1 flex-col" style={wallpaper}>
      <VoiceLight />
      <BannerWithSession />
      {props.franja}
      {props.jwtParaEnlaces && !chat.encrypted && visibleMessages?.length ? (
        // Over the messages (prototype 18/12): it comes and goes without moving the list.
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10">
          <CatchUpBanner chatId={chat.id} jwt={props.jwtParaEnlaces} unread={catchUpCount(visibleMessages, unreadAtOpen, props.yo)} sinceSeq={visibleMessages.at(-unreadAtOpen - 1)?.seq} />
        </div>
      ) : null}
      {props.revealHeld && !visibleMessages?.length ? (
        <ChatBackdrop />
      ) : visibleMessages === null ? (
        <EsqueletoDeMensajes />
      ) : visibleMessages.length === 0 ? (
        <p className="min-h-0 flex-1 pt-10 text-center text-sm text-on-surface-variant">Todavía no hay mensajes. Escribe el primero.</p>
      ) : (
        <WhatsappMarksContext.Provider value={whatsappMarks}>
        <ListaDeMensajes
          key={`${chat.id}-${props.viewId ?? 0}`}
          chat={chat}
          mensajes={visibleMessages}
          yo={props.yo}
          escribiendo={props.typist ? [props.typist] : []}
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
        </WhatsappMarksContext.Provider>
      )}
      {serviceFull ? null : chat.encrypted ? (
        // La web no tiene sobre propio todavía (§54.4): escribir acá saldría en claro.
        <p data-testid="aviso-chat-secreto" className="border-t border-outline/15 bg-surface px-4 py-4 text-center text-[13px] text-on-surface-variant">
          Este chat secreto se lee y se escribe en tu teléfono.
        </p>
      ) : (
      <>
      {props.queue}
      {props.app ? <AppCommandsBar commands={ownLila?.chatId === chat.id ? props.app.commands.filter((one) => !isAssistantCommand(one.command)) : props.app.commands} /> : null}
      {isChannel && client ? <ArchivedComposerNote client={client} /> : null}
      {whatsappTarget ? <WhatsappOfferBanner ask={whatsappAsk} /> : null}
      {props.sendLock ? (
        <p data-testid="solo-admins-escriben" className="border-t border-outline/15 bg-surface px-4 py-4 text-center text-[13px] text-on-surface-variant">{props.sendLock}</p>
      ) : (
      <Composer
        chatId={chat.id}
        onSend={props.onSend}
        onShareLocation={props.onShareLocation}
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
        ownLila={ownLila?.chatId === chat.id ? ownLila.appId : undefined}
        talkOn={Boolean(ownLila)}
        stickers={props.jwtParaEnlaces ? { jwt: props.jwtParaEnlaces, me: props.yo, chatId: chat.id, chatName: chat.name ?? chat.phone ?? '', replyToSeq: props.replyingTo, onSent: props.replyingTo ? props.onCancelarContexto : undefined } : undefined}
      />
      )}
      </>
      )}
      </div>
      )}
      <FloatingNotice text={whatsappAsk.notice} testId="aviso-whatsapp" />
      {linksOpen && linksJwt ? <LinksPage jwt={linksJwt} chat={{ id: chat.id, kind: chat.kind, name: chat.name ?? chat.phone ?? '' }} onClose={closeLinks} /> : null}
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

type HeaderProps = { chat: ChatSummary; /** A client's channel (design f-03): the building and «Cliente · N miembros». */ isClient?: boolean; /** Its own avatar, line and actions. */ own?: OwnHeader; typingName: string | null; showBack: boolean; onBack: () => void; onAbrirInfo?: () => void; /** The other's «últ. vez» in a 1:1, like the app. */ lastSeen?: string; /** «Ausente» or «Ocupado» (pending 15). */ status?: PresenceStatus; onCall?: (video: boolean) => void; callExtras?: ReactNode; /** The bookmarks of a chat with categories (José 16/12). */ links?: ReactNode; /** The ⋮ with «Fondo del chat» (José 15/12). */ jwt?: string };

/** The name alone: a channel's «#» is on its tile, as in the list and in the app (prototype `chatHeader`, José 16/12). */
function headerTitleOf(chat: ChatSummary): string {
  return chat.name ?? chat.phone ?? 'Conversación';
}

export function CabeceraDeLaConversacion(props: HeaderProps) {
  const { chat, typingName } = props;
  const title = headerTitleOf(chat);
  // One UI (José 15/12, prototype `chatHeader`): 62 tall, round 42 buttons, the 40 picture, the name at 17 and its line at 12.
  return (
    <header data-typing={typingName ? '' : undefined} className="motion-fold relative z-10 flex h-[62px] shrink-0 items-center gap-2 bg-background px-2 md:px-3">
      {props.showBack ? (
        <button type="button" data-testid="btn-volver" aria-label="Volver" onClick={props.onBack} className={`${ROUND_BUTTON} text-on-surface`}>
          <ArrowLeft size={22} />
        </button>
      ) : null}
      {/* Nombre y foto abren «Info.» (W3b), como en WhatsApp Web. */}
      <button type="button" data-testid="btn-info-del-chat" aria-label={`Info. de ${title}`} onClick={props.onAbrirInfo} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl text-left">
        <span className="motion-fold-picture flex shrink-0"><HeaderAvatar {...props} title={title} /></span>
        <div className="min-w-0 flex-1">
          {/* José 27/11: one line cut with «…», like WhatsApp (it replaces the 2 lines of 20/11). */}
          <h2 data-testid="titulo-del-chat" className="motion-fold-title truncate text-[17px] font-bold leading-tight">{title}</h2>
          <div className="motion-fold-line"><HeaderLine {...props} /></div>
        </div>
      </button>
      {/* Together, with no air between them (José 16/12: they were too far apart). */}
      <div className={HEADER_ICONS}>
        {props.links}
        {props.own ? <div className="flex shrink-0 items-center gap-1.5">{props.own.actions}</div> : <CallButtons onCall={props.onCall} callExtras={props.callExtras} />}
        <span className="hidden h-10 w-10 place-items-center text-on-surface-variant/40 sm:grid" title="Buscar (próximamente)">
          <Search size={20} />
        </span>
        {props.jwt ? <ChatHeaderMoreMenu jwt={props.jwt} /> : null}
      </div>
      <span aria-hidden className="motion-fold-divider pointer-events-none absolute inset-x-0 bottom-0 h-px bg-outline/20" />
    </header>
  );
}

/** A round 42 header button (One UI): back, call, video. */
const ROUND_BUTTON = 'grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full transition-transform hover:bg-on-surface/5 active:scale-90';

/**
 * The header's 40 picture, as the list draws it (One UI, José 15/12): a person or a group in a circle with their
 * tone, a channel in its colored tile, a client's channel in the ink tile.
 */
function HeaderAvatar(props: HeaderProps & { title: string }) {
  if (props.own) return <>{props.own.avatar}</>;
  if (props.isClient) return <span data-testid="cabecera-cliente" className="contents"><ClientTile size="header" /></span>;
  if (props.chat.channel && !props.chat.avatarUrl) return <ChannelTile name={props.chat.name} isPrivate={props.chat.channel.visibility === 'private'} size="header" />;
  return <Avatar name={props.title} kind={props.chat.kind} online={props.chat.online} foto={props.chat.avatarUrl} tone={avatarToneOf(props.title)} />;
}

/** The line under the name never disappears when nobody types: if its height changed, the header would jump with each key. */
function HeaderLine(props: HeaderProps) {
  if (props.own && !props.typingName) return <div data-testid="estado-chat" className="flex min-w-0 items-center gap-1.5 text-[12px] text-on-surface-variant">{props.own.subtitle}</div>;
  return <p data-testid="estado-chat" className={`truncate text-[12px] ${props.typingName ? 'text-primary' : 'text-on-surface-variant'}`}>{statusLineOf(props)}</p>;
}

/** A 1:1 with a person: voice or video call (José, 21/10), with «Programar llamada» behind the arrow. */
function CallButtons({ onCall, callExtras }: { onCall?: (video: boolean) => void; callExtras?: ReactNode }) {
  if (!onCall) return null;
  return (
    // One UI (prototype `chatHeader`): call first, then video.
    <div className="flex items-center text-on-surface">
      <button type="button" data-testid="btn-llamada" aria-label="Llamada" title="Llamada" onClick={() => onCall(false)} className={HEADER_ICON}>
        <Phone size={20} />
      </button>
      <button type="button" data-testid="btn-videollamada" aria-label="Videollamada" title="Videollamada" onClick={() => onCall(true)} className={HEADER_ICON}>
        <Video size={20} />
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
  // Without a token yet (opened cold without signal) the services still open, from what the phone kept (Portal E2E 22/12).
  const target = useMemo(() => (spaceId ? { jwt: jwt ?? '', spaceId, clientId } : null), [jwt, spaceId, clientId]);
  return <ClientServices people={props.people} client={props.client} records={records} focusSeq={props.focusSeq} onFocused={props.onFocused} focusServiceId={props.focusServiceId} focusReportId={props.focusReportId} onServiceFocused={props.onServiceFocused} target={target} links={props.links} onServiceOpen={props.onServiceOpen} />;
}

/** The checklist's badge: «done/total», or on a phone the open tasks it holds. */
const checklistBadge = (plan: { stages: readonly WorkStage[] | null; summary: { done: number; total: number } | null }, holdsPending: boolean): string | null => {
  if (holdsPending) return String(pendingTasks(plan.stages ?? [], new Date()).length || '') || null;
  return plan.summary?.total ? `${plan.summary.done}/${plan.summary.total}` : null;
};

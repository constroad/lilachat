import { useHeldForm } from '../ui/useAskToClose';
import { ContactNoteBannerWeb } from '../routines/ContactNoteBannerWeb';
import type { MessageTarget, NotificationLevel, WinkId } from '@lilachat/shared';
import { alreadyGreeted, isCadDocument, isOfficeDocument, newAlbumId, peopleNamesOf, viewerForwardSteps } from '@lilachat/shared';
import { Suspense, useCallback, useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { PanelDeInfo } from './info/PanelDeInfo';
import { RemindersCard } from './tarjetas/RemindersCard';
import type { ChatAction } from './menuDelChat';
import { BLOCKED_BY_ME_COMPOSER, fijadosVigentes, memberMay, memberPermissionDenied, puedeFijarEnElChat } from '@lilachat/shared';
import { formatClock, formatDayLabel, INCOGNITO_COMPOSER } from '@lilachat/shared';
import { DialogoFijar } from './DialogoFijar';
import { FranjaDeFijados } from './FranjaDeFijados';
import { ListaDeFijados, TarjetaDeFijados } from './fijados/ListaDeFijados';
import { ChecklistsCard } from './tarjetas/ChecklistsCard';
import { useFijarEnLaWeb } from './useFijarEnLaWeb';
import type { AccionSobreMensaje } from './contextoDeLaConversacion';
import { SendFilesDialog, type TypedCaption } from './EnviarArchivos';
import { stageFiles } from './stagedFiles';
import { PhotoViewer } from './VisorDeFotos';
import { PdfViewer } from './PdfViewer';
import { ChatPlanViewerWeb } from '../plan/ChatPlanViewerWeb';
import type { MensajeEnPantalla } from './types';
import { comoMensaje, usePendientesDeArchivos } from './colaDeArchivos';
import { colaDeArchivosWeb, usarJwtParaSubir } from './colaDeArchivosWeb';
import { aplicarEntrante } from '../local/mensajesLocales';
import { useHilosWeb } from './hilos/useHilosWeb';
import type { ThreadLane } from './hilos/threadLane';
import { useVoiceNoteQueue } from './useVoiceNoteQueue';
import { PanelDeHilo } from './hilos/PanelDeHilo';
import { CardCommandContext, type CardCommand } from './botBlocks/cardCommand';
import { OutsideMentionNotice } from './OutsideMentionNotice';
import { useMentionCandidatesWeb } from './useMentionCandidatesWeb';
import { useOutsideMentionsWeb } from './useOutsideMentionsWeb';
import { PanelBoundary } from '../ui/ErrorBoundary';
import { WhatsappMarksContext, type WhatsappMarksValue } from '../spaces/clients/whatsapp/WhatsappMarkChipWeb';
import { Conversation } from './Conversation';
import { ConversacionContext, type ContextoDeLaConversacion } from './contextoDeLaConversacion';
import { DialogoEliminar, DialogoInfo } from './DialogosDelMensaje';
import { DialogoReenviar } from './reenviar/DialogoReenviar';
import { NEW_SELF_TARGET } from './reenviar/forwardTargetGroups';
import { forwardedNotice, forwardTo } from './reenviar/forwardTo';
import type { ForwardSpace } from './reenviar/useSpaceTargets';
import { orderedBatch } from './seleccion/messageSelection';
import { DriveChipWebContext } from './driveSave/DriveChipWeb';
import { useDriveSaveWeb } from './driveSave/useDriveSaveWeb';
import { OfficePdfProviderWeb } from './officePdf/OfficePdfChipWeb';
import { ReportChipWebContext } from './reportPhotoSave/ReportChipWeb';
import { useReportPhotoSaveWeb, type ReportOffer } from './reportPhotoSave/useReportPhotoSaveWeb';

/** An action that also ends the selection; none when there is no action. */
const withClear = (action: (() => void) | undefined, clear: () => void) => (action ? () => { action(); clear(); } : undefined);
/** The selection's «Agregar al informe»: adding closes the selection; an off one only says why, and keeps it. */
const reportOffer = (offer: ReportOffer, clear: () => void): ReportOffer => (offer.addable ? { ...offer, onAdd: withClear(offer.onAdd, clear) } : offer);
import { SelectionBar } from './seleccion/SelectionBar';
import { useMessageSelection } from './seleccion/useMessageSelection';
import { useAccionesSobreMensajes, type AccionesDeSync } from './useAccionesSobreMensajes';
import { useDetalleDelChat } from './useDetalleDelChat';
import { loadedLastSeqOf, useRevealHold, waitsForNewest } from './openReveal';
import { cardPersonOf } from './personCard/cardPersonOf';
import { usePersonCardWeb } from './personCard/usePersonCardWeb';
import type { ChatSummary } from './types';
import { CallExtrasMenu } from './scheduledCall/CallExtrasMenu';
import type { BaseLocal } from '../local/baseLocal';
import { useDestacadosWeb } from './destacados/useDestacadosWeb';
import { TarjetaDeDestacados } from './destacados/TarjetaDeDestacados';
import { useStickers } from './stickers/useStickers';
import { fetchGifFile } from './stickers/stickersApi';
import { lazyChunk } from '../ui/lazyChunk';
import type { StickerAction } from './contextoDeLaConversacion';
import { drawsAsList, memberBadge, opensInPhotoViewer, replyOpensThread, usesFlatLayout } from '@lilachat/shared';
import { useGroupsAsList } from '../ui/groupsAsList';
import { GroupCallStripFor, useCalls } from '../calls/CallProvider';
import { useDebtChat } from './debts/useDebtChat';
import { useVisitDoor } from '../spaces/visits/useVisitDoor';
import { useVisitCardActions } from '../spaces/visits/VisitCardActions';
import { VisitActionContext } from '../spaces/visits/visitActionContext';
import { ChatQueue } from './queue/ChatQueue';
import { useMessageWindow } from './useMessageWindow';
import { windowOnScreen } from './windowOnScreen';
import { BirthdayCardWeb } from './birthdays/BirthdayCardWeb';
import { insertIntoComposer } from './composerInsert';
import { clearStickerLinkAsk, useStickerLinkAsk } from './stickers/stickerLinkAsk';

type PropsDeConversacion = ComponentProps<typeof Conversation>;

/** The clip editor for a chat's GIF, loaded when the message menu asks for it. */
const GifStickerDialog = lazyChunk(() => import('./stickers/GifStickerDialog'));
const LinkStickerDialog = lazyChunk(() => import('./stickers/LinkStickerDialog'));
/** Cutting and drawing on a picked photo (José 17/12), loaded when a thumbnail asks for it. */
const PhotoEditorWeb = lazyChunk(() => import('../media/photoEdit/PhotoEditorWeb'));

/**
 * La conversación con todo lo que se hace sobre sus mensajes (W2): el menú de
 * cada burbuja, responder, editar, eliminar, reenviar e «Info», más los nombres
 * de los miembros para autores y menciones. Así `Shell` no crece.
 */
export function ConversacionConAcciones(
  props: Omit<PropsDeConversacion, 'contexto' | 'onCancelarContexto' | 'onSend' | 'mencionables' | 'onOutsideMentions' | 'avisoDeMencion' | 'jwtParaEnlaces' | 'onElegirArchivos' | 'onNotaDeVoz' | 'onEscribiendo' | 'franja' | 'queue' | 'salto' | 'onNoEsta' | 'ventana' | 'viewId' | 'revealHeld'> & {
    /** The open's newest page answered (José 12/12): a chat behind stops waiting for it. */
    openSettled?: boolean;
    jwt: string;
    base: BaseLocal | null;
    sync: AccionesDeSync;
    chats: ChatSummary[];
    /** José 14/12: «Reenviar» also lists the channels and DMs of my spaces. */
    forwardSpaces?: readonly ForwardSpace[];
    currentSpaceId?: string | null;
    onAviso: (texto: string) => void;
    /** Los fijados viajan con la lista: tras fijar o desfijar se relee. */
    onRecargarChats: () => void;
    /** Silenciar, salir o eliminar desde «Info.» (W3b): las mismas acciones de la lista. */
    onAccionDeChat: (chat: ChatSummary, accion: ChatAction) => void;
    /** A space admin deleted the channel from «Info.». */
    onChannelDeleted?: (chat: ChatSummary) => void;
    /** E3b: a group's notification level, from «Info.». */
    onLevel: (chat: ChatSummary, level: NotificationLevel) => void;
    /** Ir a un mensaje pedido desde afuera (un destacado de la lista global, 20/10). */
    irA?: { seq: number; vez: number } | null;
    /** A 1:1 opened from a person's card (José, 25/10); a space's 1:1 comes with its summary. */
    onOpenChat?: (chatId: string, known?: ChatSummary) => void;
    /** A Dali prospect's channel (BOTS-API fase 2): who attends it, «Devolver a Dali», the result, the ficha. */
    prospectStrip?: ReactNode;
    /** Over the composer of the main conversation (a thread stays in the team): «Se envía al cliente por WhatsApp». */
    composerHint?: ReactNode;
  }
) {
  const { chat, yo, sync, onAviso } = props;
  const mensajes = useConArchivosPendientes(props.mensajes, chat.id, yo, props.jwt, props.base);
  // E3: el chat sin las respuestas de los hilos; el hilo abierto, en su panel.
  const hilos = useHilosWeb({ chatId: chat.id, jwt: props.jwt, base: props.base, yo, mensajes });
  // El detalle se relee si cambian los miembros, el nombre o la foto (llega con la
  // lista), o tras editar algo desde «Info.» (W3b).
  const [versionDelDetalle, setVersionDelDetalle] = useState(0);
  const detalle = useDetalleDelChat(chat.id, props.jwt, props.base, `${versionDelDetalle}|${chat.memberIds.join(',')}|${chat.name ?? ''}|${chat.avatarUrl ?? ''}`);
  // José 12/12: shown once, complete — its newest messages and its members, or the cap.
  const revealHeld = useRevealHold(chat.id, {
    messages: waitsForNewest({ chatLastSeq: chat.lastSeq, loadedLastSeq: loadedLastSeqOf(props.mensajes), pageSettled: Boolean(props.openSettled) }),
    detail: detalle === null,
  });
  const [infoAbierta, setInfoAbierta] = useState(false);
  // The channel's WhatsApp marks and «Enviar al grupo», read in the conversation and handed to the thread (José 25/12).
  const [threadWhatsapp, setThreadWhatsapp] = useState<WhatsappMarksValue | null>(null);
  const [cardCommand, setCardCommand] = useState<CardCommand | null>(null);
  const shareCardCommand = useCallback((run: CardCommand | null) => setCardCommand(() => run), []);
  useEffect(() => {
    setInfoAbierta(false);
  }, [chat.id]);
  const nombres = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const miembro of detalle?.miembros.values() ?? []) mapa.set(miembro.id, miembro.nombre);
    if (!mapa.has(yo)) mapa.set(yo, 'Tú');
    return mapa;
  }, [detalle, yo]);
  useVoiceNoteQueue({ chatId: chat.id, messages: hilos.visibles ?? [], names: nombres });
  /** Who has a photo, for the thread chip and root (backlog 18). */
  const photos = useMemo(() => new Map([...(detalle?.miembros.values() ?? [])].flatMap((member) => (member.foto ? [[member.id, member.foto] as const] : []))), [detalle]);
  const acciones = useAccionesSobreMensajes({ chatId: chat.id, sync, nombres, onAviso });
  const selecting = useMessageSelection(chat.id, mensajes);
  // Solo en grupos se menciona; a uno mismo, no. In a space `@` lists the whole space, and whoever is not in the channel is offered to be added (José 25/10).
  const mencionables = useMentionCandidatesWeb({ jwt: props.jwt, workspaceId: chat.workspaceId, isGroup: chat.kind === 'group', detail: detalle, myUserId: yo });
  const people = useMemo(() => peopleNamesOf(mencionables ?? [], detalle?.appIds ?? new Set<string>()), [mencionables, detalle]);
  const outsideMentions = useOutsideMentionsWeb({ jwt: props.jwt, chatId: chat.id });
  /** The files of the preview and where they go: an answer from the chat, or a reply in the open thread (José 10/11). */
  const [archivos, setArchivos] = useState<{ files: File[]; target: MessageTarget; typed?: TypedCaption } | null>(null);
  /** José 13/11: picked files wait inside the composer; the dialog is their one preview. */
  const [staged, setStaged] = useState<File[]>([]);
  // The picked photo being edited: the edited one takes its place, by the file itself.
  const [editingPhoto, setEditingPhoto] = useState<File | null>(null);
  useHeldForm(staged.length > 0);
  const [fotoAbierta, setFotoAbierta] = useState<number | null>(null);
  // Photos, GIFs and videos; never a sticker (José, 22/10: they showed up while swiping).
  const viewerPhotos = useMemo(() => (mensajes ?? []).filter(opensInPhotoViewer), [mensajes]);
  const openPhoto = useCallback((mensaje: MensajeEnPantalla) => setFotoAbierta(Math.max(0, viewerPhotos.findIndex((uno) => uno.clientKey === mensaje.clientKey))), [viewerPhotos]);
  // «Reenviar» from the viewer (José 06/12) with the message menu's guard; the viewer gives way to the dialog, drawn under it.
  const shownPhoto = fotoAbierta === null ? undefined : viewerPhotos[fotoAbierta];
  const canForwardShown = Boolean(shownPhoto && !shownPhoto.estado && viewerForwardSteps({ chatId: chat.id, seq: shownPhoto.seq, secret: Boolean(chat.encrypted), deleted: Boolean(shownPhoto.deletedAt) }));
  const forwardFromViewer = canForwardShown ? (foto: MensajeEnPantalla) => (setFotoAbierta(null), acciones.onAccion(foto, 'reenviar')) : undefined;
  const [pdfAbierto, setPdfAbierto] = useState<MensajeEnPantalla | null>(null);
  // A DWG or DXF opens in the plan viewer (José 29/12); its PDF opens over it.
  const [planAbierto, setPlanAbierto] = useState<MensajeEnPantalla | null>(null);
  const openDocument = useCallback((message: MensajeEnPantalla, options?: { asPdf?: boolean }) => (isCadDocument(message.media ?? {}) && !options?.asPdf ? setPlanAbierto(message) : setPdfAbierto(message)), []);
  const greet = useCallback(() => void sync.enviarTexto(chat.id, '👋'), [sync, chat.id]);
  const canGreet = useCallback((noticeSeq: number) => !alreadyGreeted((mensajes ?? []).map((one) => ({ seq: one.seq, senderId: one.senderId, pending: Boolean(one.estado) })), noticeSeq, yo), [mensajes, yo]);
  const replyTarget = (): MessageTarget => (acciones.replyingTo ? { replyToSeq: acciones.replyingTo } : {});
  /** A la cola (auditoría 19/10): cada burbuja aparece ya y sube por detrás; el pie va en el primero. */
  const subir = (lista: File[], pie: string, hd: boolean) => {
    const target = archivos?.target ?? replyTarget();
    // The pasted-with text went out as the caption: the field it came from empties now (José 11/11).
    archivos?.typed?.consume();
    setArchivos(null);
    setStaged([]);
    // The answer is spent like with a text: the quote strip closes.
    if (target.replyToSeq) acciones.cancelarContexto();
    // Two or more photos or videos together go as one album (pending 12).
    const albumId = lista.filter((archivo) => /^(image|video)\//.test(archivo.type)).length >= 2 ? newAlbumId() : undefined;
    lista.forEach((archivo, indice) => void colaDeArchivosWeb.encolar(chat.id, archivo, { caption: indice === 0 && pie ? pie : undefined, hd, albumId: /^(image|video)\//.test(archivo.type) ? albumId : undefined, target }));
  };
  const citado = useCallback((seq: number) => mensajes?.find((uno) => uno.seq === seq), [mensajes]);
  // Fijar mensajes (19/10): en un grupo, solo los admins.
  // Reminders stay with the admins; pinning follows the group's switch (pending 8).
  const canManage = puedeFijarEnElChat({ kind: chat.kind, esAdmin: detalle?.soyAdmin ?? false });
  const myRole = detalle?.soyAdmin ? 'admin' : 'member';
  const puedeFijar = canManage || (chat.kind === 'group' && memberMay({ permission: 'pinMessages', role: myRole, permissions: detalle?.memberPermissions }));
  const sendLock = detalle?.incognito ? INCOGNITO_COMPOSER : detalle?.blockedByMe ? BLOCKED_BY_ME_COMPOSER : chat.kind === 'group' && detalle && !memberMay({ permission: 'sendMessages', role: myRole, permissions: detalle.memberPermissions }) ? memberPermissionDenied('sendMessages') : null;
  const fijados = useMemo(() => fijadosVigentes(chat.fijados, Date.now()), [chat.fijados]);
  const seqsFijados = useMemo(() => new Set(fijados.map((uno) => uno.seq)), [fijados]);
  // José 13/11: the technical visit, from its channel or the 1:1 with the app (off until he turns it on).
  const visitDoor = useVisitDoor({ jwt: props.jwt, spaceId: chat.workspaceId, chatId: chat.id });
  // José 10/12: a notes chat that is a debt: its summary on top, its payments and «Registrar como pago».
  const debtChat = useDebtChat({ chat, jwt: props.jwt, onNotice: onAviso });
  const visitPlace = useMemo(() => (chat.workspaceId ? { jwt: props.jwt, spaceId: chat.workspaceId, chatId: chat.id } : null), [props.jwt, chat.workspaceId, chat.id]);
  const visitCard = useVisitCardActions(visitPlace);
  const fijar = useFijarEnLaWeb({ chatId: chat.id, jwt: props.jwt, onAviso, onCambio: props.onRecargarChats });
  const [salto, setSalto] = useState<{ seq: number; vez: number } | null>(null);
  // An old message opens with its context (pending 44) instead of «sube para cargarlo».
  const ventana = useMessageWindow(props.jwt, chat.id);
  // Leaving the window also forgets the jump: the remounted list would look for it again and reopen it.
  const closeWindow = useCallback(() => {
    setSalto(null);
    ventana.close();
  }, [ventana]);
  useEffect(() => {
    if (props.irA) setSalto(props.irA);
  }, [props.irA]);
  const destacados = useDestacadosWeb({ chatId: chat.id, jwt: props.jwt, secreto: Boolean(chat.encrypted) });
  const [verFijados, setVerFijados] = useState(false);
  const nombreDe = useCallback((id: string) => (id === yo ? 'Tú' : (nombres.get(id) ?? 'Alguien')), [yo, nombres]);
  const textoLocal = useCallback((seq: number) => citado(seq)?.body, [citado]);
  const abrirHilo = useCallback(
    (seq: number, lane?: ThreadLane) => {
      setInfoAbierta(false);
      hilos.abrir(seq, lane);
    },
    [hilos.abrir]
  );
  const { keepReceived, saveGif } = useStickers(props.jwt, yo);
  const calls = useCalls();
  // A chat's GIF opens the clip editor with it, so a sound can go with it (José 26/11, design sc-01a).
  const [gifSticker, setGifSticker] = useState<File | null>(null);
  // «Hacer sticker» on a pasted link or in the video player (José 06/12): this chat's dialog answers it.
  const linkSticker = useStickerLinkAsk();
  useEffect(() => clearStickerLinkAsk, []);
  const onStickerAction = useCallback(
    (mensaje: MensajeEnPantalla, action: StickerAction) => {
      if (action !== 'gif') return void keepReceived(chat.id, mensaje.seq, action === 'favorite').then(onAviso);
      const gifUrl = mensaje.media?.url;
      if (gifUrl) void fetchGifFile(gifUrl).then((fetched) => (fetched.ok ? setGifSticker(fetched.file) : onAviso(fetched.message)));
    },
    [keepReceived, chat.id, onAviso]
  );
  // Groups as flat rows, like Slack (design `s-01`): always in a company space, on request in a personal group.
  // A space's replies open threads (`flat`); the rows are bubbles unless the person asked for the list (José 25/11).
  const groupsAsList = useGroupsAsList();
  const flat = usesFlatLayout(chat, { groupsAsList });
  const listLook = drawsAsList(chat, { groupsAsList });
  const onAccion = useCallback(
    (mensaje: MensajeEnPantalla, accion: AccionSobreMensaje) => {
      if (accion === 'fijar') return fijar.pedir(mensaje.seq);
      if (accion === 'seleccionar') return selecting.controller.start(mensaje.seq);
      if (accion === 'hilo') return abrirHilo(mensaje.seq);
      // In the Slack layout «Responder» answers in the thread, as in Slack (pending 110).
      if (accion === 'responder' && !chat.encrypted && replyOpensThread({ flat, message: mensaje })) return abrirHilo(mensaje.seq);
      if (accion === 'desfijar') return void fijar.desfijar(mensaje.seq);
      if (accion === 'destacar' || accion === 'quitarDestacado') return void destacados.alternar(mensaje.seq).then((r) => !r.ok && onAviso('No se pudo destacar. Revisa tu conexión.'));
      acciones.onAccion(mensaje, accion);
    },
    [fijar, acciones, abrirHilo, destacados, onAviso, chat.encrypted, flat, selecting.controller]
  );
  const onReaccionar = useCallback(
    (seq: number, emoji: string | null) => void sync.reaccionar(chat.id, seq, emoji).then((r) => !r.ok && r.motivo && onAviso(r.motivo)),
    [sync, chat.id, onAviso]
  );
  // El recordatorio del chat (W3c): lo crean y editan quienes pueden fijar (en un grupo, sus admins), nunca en un secreto.
  const editReminder = !chat.encrypted && canManage ? props.onEditReminder : undefined;
  const badgeOf = useCallback((senderId: string) => memberBadge({ ...detalle?.pills.get(senderId), isMe: senderId === yo }), [detalle, yo]);
  const isAppOf = useCallback((senderId: string) => detalle?.pills.get(senderId)?.role === 'app', [detalle]);
  const personCard = usePersonCardWeb({ jwt: props.jwt, myUserId: yo, spaceId: chat.workspaceId, chatId: chat.id, onOpenChat: props.onOpenChat });
  const showPerson = useCallback((userId: string) => {
    const person = cardPersonOf({ userId, detail: detalle, names: nombres, myUserId: yo });
    if (person) personCard.show(person);
  }, [detalle, nombres, yo, personCard.show]);
  // Nudges and winks: in a 1:1 (not the chat with yourself), or a group whose admin allows them (José, 21/10).
  const funAllowed = chat.kind === 'direct' ? !chat.propio : chat.kind === 'group' && chat.funAllowed === true;
  const sendWink = useCallback((wink: WinkId) => void sync.sendWink(chat.id, wink).then((result) => result.ok || onAviso(result.motivo)), [sync, chat.id, onAviso]);
  // José 22/12: «Guardar en el Drive» of a client's channel: menu, selection, the bubble's chip and its sheet.
  const driveSave = useDriveSaveWeb({ chatId: chat.id, spaceId: chat.workspaceId, jwt: props.jwt, me: yo, messages: mensajes ?? null, encrypted: Boolean(chat.encrypted), onNotice: onAviso });
  // José 23/12: «Agregar al informe»: the menu's and the selection's action (it pulses), the bubble's chip, the dialog and its toast.
  const reportPhotos = useReportPhotoSaveWeb({ chatId: chat.id, spaceId: chat.workspaceId, jwt: props.jwt, me: yo, messages: mensajes ?? null, encrypted: Boolean(chat.encrypted), onNotice: onAviso });
  const contexto = useMemo<ContextoDeLaConversacion>(
    () => ({ yo, jwt: props.jwt, chat, detalle, nombres, photos, citado, onAccion, onVerFoto: openPhoto, onViewPerson: showPerson, onVerPdf: openDocument, onCancelUpload: colaDeArchivosWeb.cancel, onGreet: greet, canGreet, puedeFijar, fijados: seqsFijados, onAbrirHilo: chat.encrypted ? undefined : abrirHilo, hiloConNuevas: hilos.hiloConNuevas, onReaccionar: chat.encrypted ? undefined : onReaccionar, onEditarRecordatorio: editReminder, destacados: destacados.seqs, onStickerAction: chat.encrypted ? undefined : onStickerAction, flat: listLook, badgeOf, isAppOf, onReturnWink: funAllowed ? sendWink : undefined, onRegisterPayment: debtChat.onRegisterPayment, onSaveToDrive: driveSave.offerFor, onAddToReport: reportPhotos.offerFor, selection: chat.encrypted ? undefined : selecting.controller }),
    [yo, props.jwt, chat, detalle, nombres, photos, citado, onAccion, openPhoto, showPerson, openDocument, greet, canGreet, puedeFijar, seqsFijados, abrirHilo, hilos.hiloConNuevas, onReaccionar, editReminder, destacados.seqs, onStickerAction, listLook, badgeOf, isAppOf, funAllowed, sendWink, debtChat.onRegisterPayment, driveSave.offerFor, reportPhotos.offerFor, selecting.controller]
  );

  // Calls: a 1:1 with a person, never with yourself or an installed app (a bot does not answer).
  const otherId = chat.kind === 'direct' && !chat.propio ? chat.memberIds.find((id) => id !== yo) : undefined;
  const canCall = Boolean(otherId) && detalle?.pills.get(otherId ?? '')?.role !== 'app';
  // Pending 56: a group or channel calls everyone in it (not a secret one, not from outside).
  const groupCall = chat.kind === 'group' && !chat.encrypted && chat.memberIds.includes(yo);
  const onCall = canCall ? (video: boolean) => calls.call(chat.id, chat.name ?? chat.phone ?? 'Llamada', video) : groupCall ? (video: boolean) => calls.callGroup(chat.id, chat.name ?? 'Grupo', video) : undefined;
  return (
    <ConversacionContext.Provider value={contexto}><OfficePdfProviderWeb enabled={!chat.encrypted} viewOnly={chat.whatsapp === true} chatId={chat.id} jwt={props.jwt} onNotice={onAviso}><DriveChipWebContext.Provider value={driveSave.chip}><ReportChipWebContext.Provider value={reportPhotos.chip}>
      {/* The visit card's buttons (lv01) open in the chat and in its threads. */}
      <VisitActionContext.Provider value={visitCard.open}>
      <Conversation
        {...props}
        thread={hilos.raiz ? { root: hilos.raiz, replies: hilos.respuestas } : undefined}
        onWhatsappMarks={setThreadWhatsapp}
        revealHeld={revealHeld}
        onCardCommand={shareCardCommand}
        onCreateReminder={!chat.encrypted && canManage ? props.onCreateReminder : undefined}
        sendLock={sendLock}
        // En un grupo, quién escribe (el socket trae su id).
        typingName={props.typingName ? nombres.get(props.typingName) ?? 'Alguien' : null}
        typist={props.typingName ? { id: props.typingName, name: nombres.get(props.typingName) ?? 'Alguien', foto: photos.get(props.typingName) ?? (chat.kind === 'direct' ? chat.avatarUrl : undefined) } : null}
        onEscribiendo={() => sync.avisarEscribiendo(chat.id)}
        contexto={acciones.contexto}
        onCancelarContexto={acciones.cancelarContexto}
        replyingTo={acciones.replyingTo}
        onNudge={funAllowed ? () => void sync.sendNudge(chat.id).then((result) => result.ok || onAviso(result.motivo)) : undefined}
        onCall={onCall}
        callStrip={groupCall ? <GroupCallStripFor chatId={chat.id} chatName={chat.name ?? 'Grupo'} /> : undefined}
        callExtras={canCall ? <CallExtrasMenu jwt={props.jwt} chat={{ id: chat.id, name: chat.name ?? chat.phone ?? 'Conversación' }} /> : undefined}
        onWink={funAllowed ? (wink) => {
          // From the quote strip a wink answers that message, like a sticker (José 10/11).
          const replyToSeq = acciones.replyingTo;
          void sync.sendWink(chat.id, wink, replyToSeq).then((result) => result.ok || onAviso(result.motivo));
          if (replyToSeq) acciones.cancelarContexto();
        } : undefined}
        mencionables={mencionables}
        people={people}
        onOutsideMentions={outsideMentions.notify}
        avisoDeMencion={<>{props.composerHint}<OutsideMentionNotice outside={outsideMentions} /></>}
        jwtParaEnlaces={chat.encrypted ? undefined : props.jwt}
        onElegirArchivos={(files) => setStaged((current) => stageFiles(current, files))}
        staged={staged.length ? { files: staged, onRemove: (index) => setStaged((current) => current.filter((_, at) => at !== index)), onPreview: () => setArchivos({ files: staged, target: replyTarget() }), onEdit: (index) => setEditingPhoto(staged[index] ?? null), onSend: (caption) => subir(staged, caption, false) } : undefined}
        onNotaDeVoz={(nota) => void colaDeArchivosWeb.encolar(chat.id, nota.file, { durationMs: nota.ms, onda: nota.onda, hd: true })}
        mensajes={ventana.window ? windowOnScreen(ventana.window, hilos.visibles ?? []) : hilos.visibles}
        hayAnteriores={ventana.window ? ventana.window.hasOlder : props.hayAnteriores}
        onCargarAnteriores={ventana.window ? () => void ventana.loadOlder() : props.onCargarAnteriores}
        ventana={ventana.window ? { hasNewer: ventana.window.hasNewer, onCargarSiguientes: () => void ventana.loadNewer(), onIrAlUltimo: closeWindow } : undefined}
        viewId={ventana.viewId}
        onReintentar={(clave) => (colaDeArchivosWeb.tiene(clave) ? void colaDeArchivosWeb.reintentar(clave) : props.onReintentar(clave))}
        onDescartar={(clave) => (colaDeArchivosWeb.tiene(clave) ? colaDeArchivosWeb.descartar(clave) : props.onDescartar(clave))}
        onShareLocation={sync.sendLocation ? (location) => sync.sendLocation!(chat.id, location) : undefined}
        onSend={(texto, menciones) => {
          // Writing goes back to the end, like WhatsApp.
          closeWindow();
          void acciones.enviar(texto, menciones);
        }}
        franja={
          <>
          {debtChat.summary}
          {props.prospectStrip}
          {visitDoor.strip}
          {chat.kind === 'direct' ? <ContactNoteBannerWeb chatId={chat.id} jwt={props.jwt} note={detalle?.routines?.contactNote} /> : null}
          <FranjaDeFijados
            fijados={fijados}
            nombreDe={nombreDe}
            textoLocal={textoLocal}
            puedeDesfijar={puedeFijar}
            onIr={(seq) => setSalto({ seq, vez: Date.now() })}
            onDesfijar={(seq) => void fijar.desfijar(seq)}
            onVerTodos={() => setVerFijados(true)}
          />
          </>
        }
        queue={chat.kind === 'notas' ? null : <ChatQueue jwt={props.jwt} chatId={chat.id} onOpen={(seq) => setSalto({ seq, vez: Date.now() })} />}
        salto={salto}
        onIrA={(seq) => setSalto({ seq, vez: Date.now() })}
        onNoEsta={() => {
          if (!salto || chat.encrypted) return onAviso('Ese mensaje está más arriba: sube para cargarlo.');
          void ventana.jumpTo(salto.seq).then((outcome) => {
            if (outcome.status === 'thread') abrirHilo(outcome.root);
            else if (outcome.status === 'missing') onAviso('Ese mensaje ya no está en el chat.');
            else if (outcome.status === 'error') onAviso('No se pudo abrir ese mensaje. Revisa tu conexión.');
          });
        }}
        onAbrirInfo={() => {
          hilos.cerrar();
          setInfoAbierta(true);
        }}
      />
      {hilos.raiz ? (
        <PanelBoundary label="el hilo" onClose={hilos.cerrar}>
        <CardCommandContext.Provider value={cardCommand}>
        <WhatsappMarksContext.Provider value={threadWhatsapp}>
        <PanelDeHilo
          chat={chat}
          raiz={hilos.raiz}
          respuestas={hilos.respuestas}
          lane={hilos.carril ?? undefined}
          onWholeThread={() => hilos.abrir(hilos.raiz!.seq)}
          yo={yo}
          nombres={nombres}
          photos={photos}
          mencionables={mencionables}
          onOutsideMentions={outsideMentions.notify}
          avisoDeMencion={<OutsideMentionNotice outside={outsideMentions} />}
          onEnviar={(texto, enElChat, menciones) => void sync.enviarTexto(chat.id, texto, { hiloDe: hilos.raiz!.seq, ...(enElChat ? { enElChat: true } : {}), ...(menciones?.length ? { menciones } : {}) })}
          onReintentar={props.onReintentar}
          onDescartar={props.onDescartar}
          onEdit={(seq, text) => sync.editar(chat.id, seq, text)}
          onFiles={chat.encrypted ? undefined : (files, enElChat, typed) => setArchivos({ files, typed, target: { hiloDe: hilos.raiz!.seq, ...(enElChat ? { enElChat: true } : {}) } })}
          stickers={chat.encrypted ? undefined : { jwt: props.jwt, me: yo, chatId: chat.id, chatName: chat.name ?? chat.phone ?? '' }}
          onCerrar={hilos.cerrar}
        />
        </WhatsappMarksContext.Provider>
        </CardCommandContext.Provider>
        </PanelBoundary>
      ) : null}
      {infoAbierta ? (
        <PanelBoundary label="la información del chat" onClose={() => setInfoAbierta(false)}>
        <PanelDeInfo
          chat={chat}
          detalle={detalle}
          yo={yo}
          jwt={props.jwt}
          base={props.base}
          onCerrar={() => setInfoAbierta(false)}
          onAviso={onAviso}
          onCambio={() => {
            setVersionDelDetalle((anterior) => anterior + 1);
            props.onRecargarChats();
          }}
          onAccionDeChat={props.onAccionDeChat}
          onCall={onCall}
          onLevel={props.onLevel}
          onVerFoto={openPhoto}
          onViewPerson={showPerson}
          onChannelDeleted={props.onChannelDeleted}
          tarjetas={<>{chat.encrypted ? null : <ChecklistsCard chatId={chat.id} jwt={props.jwt} onOpen={(seq) => setSalto({ seq, vez: Date.now() })} />}{chat.encrypted ? null : <RemindersCard chatId={chat.id} jwt={props.jwt} onEdit={editReminder} />}<TarjetaDeFijados fijados={fijados} nombreDe={nombreDe} textoLocal={textoLocal} onVerTodos={() => setVerFijados(true)} />{chat.encrypted ? null : <TarjetaDeDestacados chatId={chat.id} jwt={props.jwt} yo={yo} cuantos={destacados.seqs.size} onIr={(seq) => setSalto({ seq, vez: Date.now() })} />}</>}
        />
        </PanelBoundary>
      ) : null}
      {verFijados ? (
        <ListaDeFijados fijados={fijados} nombreDe={nombreDe} textoLocal={textoLocal} puedeDesfijar={puedeFijar} onIr={(seq) => setSalto({ seq, vez: Date.now() })} onDesfijar={(seq) => void fijar.desfijar(seq)} onCerrar={() => setVerFijados(false)} />
      ) : null}
      {debtChat.dialogs}
      {visitDoor.screen}
      {visitCard.overlay}
      {fijar.pidiendo !== null ? <DialogoFijar onFijar={(duracion) => void fijar.fijar(duracion)} onCerrar={fijar.cancelar} /> : null}
      {acciones.eliminando ? (
        <DialogoEliminar
          mensaje={acciones.eliminando}
          yo={yo}
          appMessageByAdmin={Boolean(detalle?.soyAdmin && isAppOf(acciones.eliminando.senderId))}
          onParaTodos={() => sync.eliminarParaTodos(chat.id, acciones.eliminando!.seq)}
          onParaMi={() => sync.eliminarParaMi(chat.id, acciones.eliminando!.seq)}
          onCerrar={acciones.cerrarEliminar}
          onAviso={onAviso}
        />
      ) : null}
      {selecting.selection.active ? <SelectionBar count={selecting.selection.seqs.size} onClose={selecting.controller.clear} onForward={() => acciones.reenviarVarios(orderedBatch(mensajes ?? [], selecting.selection.seqs))} onSaveToDrive={withClear(driveSave.offerFor(orderedBatch(mensajes ?? [], selecting.selection.seqs)), selecting.controller.clear)} report={reportOffer(reportPhotos.offerFor(orderedBatch(mensajes ?? [], selecting.selection.seqs)), selecting.controller.clear)} /> : null}{driveSave.sheet}{reportPhotos.sheet}
      {acciones.reenviando ? (
        <DialogoReenviar
          jwt={props.jwt}
          chats={props.chats}
          spaces={props.forwardSpaces}
          currentSpaceId={props.currentSpaceId}
          count={acciones.reenviando.length}
          onAviso={onAviso}
          onCerrar={acciones.cerrarReenviar}
          onReenviar={(destinos, mensaje) => {
            const originals = acciones.reenviando!;
            acciones.cerrarReenviar();
            selecting.controller.clear();
            void forwardTo({ jwt: props.jwt, targets: destinos, originals, note: mensaje, sync }).then((motivo) => {
              onAviso(motivo ?? forwardedNotice(originals.length, destinos.length));
              // Un «Tú» recién creado tiene que aparecer en la lista.
              if (destinos.includes(NEW_SELF_TARGET)) props.onRecargarChats();
            });
          }}
        />
      ) : null}
      {archivos ? <SendFilesDialog archivos={archivos.files} initialCaption={archivos.typed?.text} onCerrar={() => setArchivos(null)} onEnviar={subir} /> : null}
      {editingPhoto ? (
        <Suspense fallback={null}>
          <PhotoEditorWeb file={editingPhoto} onCancel={() => setEditingPhoto(null)} onDone={(edited) => (setStaged((current) => current.map((file) => (file === editingPhoto ? edited : file))), setEditingPhoto(null))} />
        </Suspense>
      ) : null}
      {fotoAbierta !== null ? <PhotoViewer fotos={viewerPhotos} indice={fotoAbierta} onCambiar={setFotoAbierta} onCerrar={() => setFotoAbierta(null)} onMakeSticker={chat.encrypted ? undefined : (foto) => void saveGif({ chatId: chat.id, seq: foto.seq }).then(onAviso)} onForward={forwardFromViewer} /> : null}
      {personCard.element}
      {gifSticker ? (
        <Suspense fallback={null}>
          <GifStickerDialog jwt={props.jwt} me={yo} chatId={chat.id} chatName={chat.name ?? chat.phone ?? ''} gif={gifSticker} onClose={() => setGifSticker(null)} />
        </Suspense>
      ) : null}
      {linkSticker && !chat.encrypted ? (
        <Suspense fallback={null}>
          <LinkStickerDialog key={linkSticker} jwt={props.jwt} me={yo} chatId={chat.id} chatName={chat.name ?? chat.phone ?? ''} url={linkSticker} onClose={clearStickerLinkAsk} />
        </Suspense>
      ) : null}
      {planAbierto?.media?.url ? <ChatPlanViewerWeb jwt={props.jwt} chatId={chat.id} mensaje={planAbierto} covered={pdfAbierto !== null} onViewPdf={() => setPdfAbierto(planAbierto)} onClose={() => setPlanAbierto(null)} /> : null}
      {pdfAbierto?.media?.url ? <PdfViewer jwt={props.jwt} chatId={chat.id} seq={pdfAbierto.seq} office={isOfficeDocument(pdfAbierto.media)} plan={isCadDocument(pdfAbierto.media)} fileName={pdfAbierto.media.fileName ?? 'Documento PDF'} downloadUrl={pdfAbierto.media.url} subtitle={`${formatDayLabel(pdfAbierto.at)}, ${formatClock(pdfAbierto.at)}`} onClose={() => setPdfAbierto(null)} /> : null}
      {chat.encrypted ? null : <BirthdayCardWeb chatId={chat.id} chatName={chat.name ?? ''} isGroup={chat.kind === 'group'} me={yo} messages={mensajes ?? []} names={nombres} photos={photos} onReact={(emoji) => void sync.enviarTexto(chat.id, emoji)} onGreet={insertIntoComposer} />}
      {acciones.viendoInfo ? <DialogoInfo chatId={chat.id} mensaje={acciones.viendoInfo} jwt={props.jwt} onCerrar={acciones.cerrarInfo} /> : null}
      </VisitActionContext.Provider>
    </ReportChipWebContext.Provider></DriveChipWebContext.Provider></OfficePdfProviderWeb></ConversacionContext.Provider>
  );
}

/**
 * Los mensajes del chat con los archivos que todavía suben (auditoría 19/10):
 * lo pendiente va al final en el orden en que se mandó, y lo que ya llegó
 * confirmado (por el socket o por la respuesta) no sale dos veces.
 */
function useConArchivosPendientes(mensajes: MensajeEnPantalla[] | null, chatId: string, yo: string, jwt: string, base: BaseLocal | null): MensajeEnPantalla[] | null {
  const pendientes = usePendientesDeArchivos(colaDeArchivosWeb, chatId);
  useEffect(() => {
    usarJwtParaSubir(jwt);
  }, [jwt]);
  useEffect(() => {
    colaDeArchivosWeb.configurar({ alConfirmar: (mensaje) => base && void aplicarEntrante(base, mensaje) });
  }, [base]);
  return useMemo(() => {
    if (!mensajes || pendientes.length === 0) return mensajes;
    const confirmadas = new Set(mensajes.map((uno) => uno.clientKey));
    const enCola = pendientes.map((uno) => comoMensaje(uno, yo)).filter((uno) => !confirmadas.has(uno.clientKey));
    const listos = mensajes.filter((uno) => !uno.estado);
    const enviando = [...mensajes.filter((uno) => uno.estado), ...enCola].sort((a, b) => a.at.localeCompare(b.at));
    return [...listos, ...enviando];
  }, [mensajes, pendientes, yo]);
}


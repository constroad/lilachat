import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLilaChat } from './voice/dictate';
import { SpaceEmojisProvider } from '../spaces/customEmojis';
import { OverlayHost } from '../ui/overlay/OverlayHost';
import { useChannelWork } from './workPlan/ChannelWorkTabs';
import { Text, View } from 'react-native';
import { ProgramarMensajeModal } from './ProgramarMensajeModal';
import { ProgramadosDelChat } from './ProgramadosDelChat';
import { ChatQueue } from './ChatQueue';
import type { FlashListRef } from '@shopify/flash-list';
import { ChatBottom, ChatKeyboardArea } from './ChatBottom';
import { VoiceLight } from './voice/VoiceLight';
import type { MencionEnMensaje } from '@lilachat/shared';
import { chatHasActionPlace, clientHeaderSubtitle, personOfMember } from '@lilachat/shared';
import { timed, useRenderCost } from '../diagnostico/frameMonitor';
import { useFunActions } from './nudge';
import { useCallBack } from './useCallBack';
import { AttachSheet } from './AttachSheet';
import { CrearDesdeElChat, type QueSeCrea } from './CrearDesdeElChat';
import { AccionesDeTarjetaContext } from './accionesDeTarjeta';
import type { AgendaReminder } from '../agenda/agendaApi';
import { CatchUpBanner } from './CatchUpBanner';
import { ThreadRepliesBanner } from './ThreadRepliesBanner';
import { useOpeningHold } from './useOpeningHold';
import { catchUpCount } from '@lilachat/shared';
import { SecretChatBanner } from '../crypto/SecretChatBanner';
import { useSecretChat } from '../crypto/useSecretChat';
import { previewDeMensaje } from './MessageRow';
import { offerFileActions } from './fileActions';
import { Composer, type ComposerHandle } from './Composer';
import { useChatCommandsWithActions } from './commands/useChatCommands';
import { ChatDetailScreen } from './ChatDetailScreen';
import { useChat } from './useChat';
import { GroupCallStrip, useLlamadas } from '../calls/ProveedorDeLlamadas';
import { useVisitDoor } from '../spaces/visits/useVisitDoor';
import { useProspectDoor } from '../spaces/dali/useProspectDoor';
import { useArchivosDelChat } from './useArchivosDelChat';
import { useLimpiarAvisoDelChat } from './useLimpiarAvisoDelChat';
import { SeleccionDeMensaje } from './SeleccionDeMensaje';
import { useSeleccionDeMensajes } from './useSeleccionDeMensajes';
import { useProgramados } from './useProgramados';
import { VisorDelChat } from './VisorDelChat';
import { usePdfViewer } from './pdf/usePdfViewer';
import { OfficePdfProvider } from './officePdf/OfficePdfChip';
import { useSharedForViewer } from './useSharedForViewer';
import { EncabezadoDelChat } from './EncabezadoDelChat';
import { ChatPushIn } from './ChatOpeningMotion';
import { SendFlightLayer } from './SendFlightLayer';
import { sendFlight } from './sendFlight';
import { HeaderFoldProvider } from './HeaderFold';
import { EnviarFotos } from './EnviarFotos';
import { useChatAttachments } from './useAdjuntosDelChat';
import { withoutHidden, useOcultos } from './ocultos';
import { useDivisorNoLeidos } from './useDivisorNoLeidos';
import { useMargenes } from '../ui/useMargenes';
import { useColores } from '../ui/tema';
import { BuscadorDelChat } from './BuscadorDelChat';
import { useBuscarEnChat } from './useBuscarEnChat';
import { useChatHeaderMenu, type DetailSection } from './useChatHeaderMenu';
import { citadosPorSeq, fotosDelChat } from './filasDelChat';
import { useGrupo } from './useGrupo';
import { usePersonCard } from './personCard/usePersonCard';
import { ComposerLocked } from './FueraDelGrupo';
import { useChatSubtitle } from './useChatSubtitle';
import { channelTag } from './cabeceraDelChat';
import { usePresenceStatus } from './presenceStatus';
import { useDibujarFila, type MessageCell } from './useDibujarFila';
import { useUltimaVez } from './useUltimaVez';
import { ListaDeMensajes } from './ListaDeMensajes';
import { TypingRow } from './typing/TypingRow';
import { useRespuestaYEdicion } from './useRespuestaYEdicion';
import { useAtrasDelChat } from './useAtrasDelChat';
import { useMensajeFallido } from './useMensajeFallido';
import { useAlAbrirElChat } from './useAlAbrirElChat';
import { useIrAMensaje } from './useIrAMensaje';
import { useFijarMensajes } from './useFijarMensajes';
import { ContactNoteBanner } from './ContactNoteBanner';
import { useMentionCandidates } from './useMentionCandidates';
import { useOutsideMentions } from './useOutsideMentions';
import { useDestacadosDelChat } from './destacados/useDestacadosDelChat';
import { useAcuseVivo } from './acuseVivo';
import { useHilosEnElChat } from './useHilosEnElChat';
import { HiloScreen } from './HiloScreen';
import type { PropsDelChat } from './propsDelChat';
import { useReaccionesEnPantalla } from './reacciones/useReaccionesEnPantalla';
import { ChatInfoCards } from './ChatInfoCards';
import { subscribeComposerInserts } from './composerInsert';
import { ChatCamera } from './camara/CamaraDelChat';
import { useChatWindow } from './useChatWindow';
import { useClipSharing } from './useClipSharing';
import { offerCallLink } from './scheduledCall/callLinks';
import { BirthdayCard } from './birthdays/BirthdayCard';
import { NoteLinksContext } from './links/NoteLinkBubble';
import { DriveChipContext } from './driveSave/DriveChip';
import { WhatsappMarkContext } from '../spaces/clients/whatsapp/WhatsappMark';
import { useDriveSave } from './driveSave/useDriveSave';
import { ReportChipContext } from './reportPhotoSave/ReportChip';
import { useReportPhotoSave } from './reportPhotoSave/useReportPhotoSave';
import { useNotesLinks } from './links/useNotesLinks';
import { useDebtChat } from './debts/useDebtChat';
import { useChatOpeningGate, useFirstUse } from './chatMountHelpers';
import { useMessageMenu } from './useMessageMenu';

/** El pie del composer con el teclado abierto (dp). */
const MARGEN_CON_TECLADO = 8;

/**
 * La conversación (diseño Stitch «Chat de Grupo»). Burbuja propia a la derecha
 * en acento; la ajena a la izquierda en superficie — y la esquina-cola de 4px
 * apunta al emisor, que es el token `rounded-tail` de Vivid Pulse.
 */
export function ChatScreen({
  chatId,
  chatName,
  chatAvatarUrl,
  credential,
  othersReadSeq,
  acuseDe,
  othersDeliveredSeq,
  unread,
  readSeq,
  lastSeqInicial,
  pinnedFromEntry,
  irASeq, openThread, highlightReply, requestedAt,
  encrypted,
  otherUserId,
  esBorrador = false, linksSorted, debtId, workspaceId, appId, prospect, whatsappGroup = false, onBack,
}: PropsDelChat) {
  useRenderCost('chat');
  useChatOpeningGate(chatId); // Side requests wait for the slide-in (José 14/12).
  const colores = useColores();
  const margenes = useMargenes();
  const secreto = useSecretChat({
    credential,
    otherUserId: otherUserId ?? null,
    enabled: Boolean(encrypted),
  });
  const sesionLista = encrypted && secreto.estado === 'listo' ? secreto : null;
  useLimpiarAvisoDelChat(chatId);
  const acuseDeLaLista = useAcuseVivo(chatId);
  const [mediaError, setMediaError] = useState('');
  const {
    eliminar,
    editar,
    reaccionar,
    messages,
    pending,
    connected,
    othersRead,
    othersDelivered,
    enLinea,
    escribiendo,
    avisarEscribiendo,
    send,
    markRead,
    cargandoAnteriores,
    hayAnteriores,
    cargarAnteriores, serverPageReady,
  } = useChat({
    onActionFailed: setMediaError,
    chatId,
    token: credential.jwt,
    miUserId: credential.userId,
    seal: sesionLista?.seal,
    open: sesionLista?.open,
    acuseDe,
    // Lo que la lista sabe ahora (en vivo y releído al reconectar), no solo la foto de la ruta.
    baseLeido: Math.max(othersReadSeq, acuseDeLaLista.leido),
    baseEntregado: Math.max(othersDeliveredSeq, acuseDeLaLista.entregado),
  });
  // El borrador vive en el Composer (FL2): una tecla ya no re-renderiza esto.
  const composerRef = useRef<ComposerHandle>(null);
  // Dali's quick replies (IA link 346) write into the field from the composer's note.
  useEffect(() => subscribeComposerInserts((text) => composerRef.current?.insertEmoji(text)), []);
  /** Respondiendo (deslizando sobre un mensaje) o editando uno propio. */
  const respuesta = useRespuestaYEdicion({ editar, onError: setMediaError });

  // Mensajes programados (F11): long-press en enviar abre el modal.
  const programados = useProgramados({ jwt: credential.jwt, chatId, alProgramado: () => composerRef.current?.limpiar() });
  const [attachOpen, setAttachOpen] = useState(false);
  const [creando, setCreando] = useState<QueSeCrea>(null);
  const [falloCifrado, setFalloCifrado] = useState(false);
  // Las llamadas son de la sesión (FL8): suenan en cualquier pantalla.
  const { llamar, callGroup } = useLlamadas();

  const archivosEnCola = useArchivosDelChat(chatId);
  /** El `seq` de la foto abierta a pantalla completa, o `null`. */
  const [viendoSeq, setViendoSeq] = useState<number | null>(null);
  // E3: las respuestas de un hilo no van en el chat; el hilo abierto, en su pantalla.
  const hilos = useHilosEnElChat({ chatId, yo: credential.userId, jwt: credential.jwt, messages, pending, queued: archivosEnCola, openThread, requestedAt });
  /** Los mensajes elegidos con pulsación larga (FL9: uno o varios). */
  const seleccion = useSeleccionDeMensajes(messages);
  const debtChat = useDebtChat({ debtId, jwt: credential.jwt, selected: seleccion.mensajes, clearSelection: seleccion.soltar });
  const destacados = useDestacadosDelChat({ chatId, jwt: credential.jwt, secreto: Boolean(encrypted) });
  const { ocultos, ocultar } = useOcultos(chatId, credential.jwt);
  // One's own chat with the space's Lila (José 17/12): a plain line goes to her, and the mic talks with her.
  const ownLila = useLilaChat(credential.jwt, workspaceId);
  const commands = useChatCommandsWithActions({ jwt: credential.jwt, chatId, workspaceId, shareable: !esBorrador && !otherUserId, actionPlace: !esBorrador && chatHasActionPlace({ workspaceId, isGroup: !otherUserId, appId }) });
  const [verDetalle, setVerDetalle] = useState(false);
  const [detailSection, setDetailSection] = useState<DetailSection | null>(null);
  /**
   * Lo que se cambió en el detalle, para pintarlo YA en esta cabecera.
   *
   * Los props vienen de la lista, que es una foto del momento en que se abrió
   * el chat: sin esto, cambiar el nombre del grupo lo mostraba nuevo adentro
   * del detalle y viejo al cerrarlo, que se lee como que no se guardó.
   */
  const [infoPropia, setInfoPropia] = useState<{ name?: string; avatarUrl?: string }>({});

  const { cancelarRespuesta } = respuesta;
  const alEnviar = useCallback(
    async (texto: string, respondeA?: number, menciones?: (texto: string) => MencionEnMensaje[]) => {
      cancelarRespuesta();
      // Lo que mando yo SIEMPRE se ve: aunque estuviera leyendo arriba. At the end, the text in flight takes it there (`sendGlide`).
      if (!sendFlight.glides()) requestAnimationFrame(() => timed('ir-al-final', () => listaRef.current?.scrollToEnd({ animated: true })));
      const resultado = await send(texto, respondeA, menciones);
      // Si NO se pudo cifrar, no salió y se dice: en un chat con candado, callar engaña.
      if (resultado?.ok) return true;
      setFalloCifrado(true);
      return false;
    },
    [send, cancelarRespuesta]
  );
  const alAdjuntar = useCallback(() => setAttachOpen(true), []);
  const { staged, fotosElegidas, cerrarFotos, alEnviarFotos, alCamara, alNotaDeVoz, pickFromGallery, pickMedia, pastePhoto, pickFile, camara } =
    useChatAttachments({ chatId, onError: setMediaError, target: () => (respuesta.respondiendoA ? { replyToSeq: respuesta.respondiendoA.seq } : {}), onTargetSpent: respuesta.cancelarRespuesta });

  const nombreVisible = infoPropia.name ?? chatName;

  // The header's subtitle (`useChatSubtitle`): in a 1:1 we know who the other is (`otherUserId`).
  const esGrupoChat = !esBorrador && (otherUserId === null || otherUserId === undefined);
  const otroEscribe = otherUserId ? escribiendo.has(otherUserId) : escribiendo.size > 0;
  const otroEnLinea = otherUserId ? enLinea.has(otherUserId) : false;
  const ultimaVez = useUltimaVez(otherUserId);
  const grupo = useGrupo(chatId, credential.jwt, esGrupoChat);
  const fun = useFunActions({ chatId, isGroup: esGrupoChat, isDraft: esBorrador, detailAllows: grupo.funAllowed, onError: setMediaError });
  const nombresDelGrupo = grupo.nombres;
  const fotosDelGrupo = grupo.fotos;
  // En un 1:1 el otro se llama como el chat (reacciones y fijados).
  const nombresDeReacciones = useMemo(() => (esGrupoChat ? nombresDelGrupo : new Map(otherUserId ? [[otherUserId, chatName]] : [])), [esGrupoChat, nombresDelGrupo, otherUserId, chatName]);
  const nombreDe = useCallback((id: string) => (id === credential.userId ? 'Tú' : (nombresDeReacciones.get(id) ?? 'Alguien')), [credential.userId, nombresDeReacciones]);
  // In a space `@` lists the whole space; whoever is not in the channel is offered to be added (José 25/10).
  const mencionables = useMentionCandidates({ jwt: credential.jwt, workspaceId, inChat: esGrupoChat ? grupo.mencionables : undefined, myUserId: credential.userId });
  const outsideMentions = useOutsideMentions({ jwt: credential.jwt, chatId });
  /** Me sacaron del grupo (FL9d): se lee, pero ya no se escribe. */
  const fueraDelGrupo = esGrupoChat && grupo.soyMiembro === false;
  const soyAdminDelGrupo = esGrupoChat && grupo.soyAdmin(credential.userId);
  // Editing the chat's reminder by tapping its card: in a group, its admins; in a 1:1 or a draft, anyone (19-20/10).
  const puedeEditarRecordatorios = !esGrupoChat || soyAdminDelGrupo;
  const callBack = useCallBack({ chatId, name: nombreVisible, callName: chatName, jwt: credential.jwt, enabled: Boolean(otherUserId), llamar });
  const runLine = encrypted || fueraDelGrupo || grupo.sendLock(credential.userId) ? undefined : commands.runCardLine;
  // Fuera del grupo no se listan miembros: ya no es «QA Ana, Vos».
  const otherStatus = usePresenceStatus(otherUserId);
  const channelWork = useChannelWork({ enabled: Boolean(workspaceId && esGrupoChat && !appId && !encrypted), jwt: credential.jwt, chatId, channelName: nombreVisible, yo: credential.userId, names: nombresDelGrupo, apps: grupo.appIds, spaceId: workspaceId, onOpenRecord: (seq) => saltarA(seq, 'Ese registro está más arriba: sube para cargarlo.'), actions: commands.buttons, runAction: commands.appAnswers.runAction, messages, thread: { root: hilos.raiz, replies: hilos.respuestas } });
  // José 22/12: «Guardar en el Drive» of a client's channel: the bar's action, the bubble's chip and its sheet.
  const driveSave = useDriveSave({ client: channelWork.client, spaceId: workspaceId, jwt: credential.jwt, chatId, me: credential.userId, messages });
  // José 23/12: «Agregar al informe»: the bar's action (it pulses), the bubble's chip, its sheet and the toast with «Deshacer».
  const reportPhotos = useReportPhotoSave({ client: channelWork.client, spaceId: workspaceId, jwt: credential.jwt, chatId, me: credential.userId, messages, openReport: channelWork.openService });
  // José 13/11: the technical visit, from its channel or the 1:1 with the app (off until he turns it on).
  const visitDoor = useVisitDoor({ jwt: credential.jwt, spaceId: workspaceId, chatId });
  const prospectDoor = useProspectDoor({ jwt: credential.jwt, spaceId: workspaceId, chatId, me: credential.userId, name: nombreVisible, enabled: Boolean(prospect) }); // A Dali prospect's channel (dl-02).
  const accionesDeTarjeta = useMemo(() => ({ editarRecordatorio: puedeEditarRecordatorios ? (recordatorio: AgendaReminder) => setCreando({ recordatorio }) : undefined, callBack: callBack.actions, runLine, openOrderCard: channelWork.openOrderCard, openVisit: visitDoor.openVisit, openService: channelWork.openService, seesMoney: Boolean(channelWork.client?.access?.money), openThread: encrypted ? undefined : hilos.abrir }), [encrypted, hilos.abrir, puedeEditarRecordatorios, callBack.actions, runLine, channelWork.openOrderCard, channelWork.openService, channelWork.client?.access?.money, visitDoor.openVisit]);
  const subtitulo = useChatSubtitle({ fueraDelGrupo, esBorrador, esGrupo: esGrupoChat, workspaceId, escriben: [...escribiendo], otroEnLinea, otroEstado: otherStatus, ultimaVez, nombres: nombresDelGrupo, totalMembers: grupo.members.length, yo: credential.userId });
  const fotoVisible = infoPropia.avatarUrl ?? chatAvatarUrl;

  /**
   * La lista, para poder mandarla al final: con MENOS contenido que pantalla
   * el ancla al fondo dejaba la última fila debajo de la barra de escribir.
   */
  const listaRef = useRef<FlashListRef<MessageCell> | null>(null);
  // The rows on screen: the live end, or a window around an old message (pending 44).
  const clipSharing = useClipSharing({ chatId, encrypted: Boolean(encrypted), onError: setMediaError });
  const ventana = useChatWindow({ jwt: credential.jwt, chatId, encrypted: Boolean(encrypted), messages, hilos, ocultos, archivosEnCola, listaRef, onNoEsta: setMediaError, onThread: hilos.abrir });
  const rows = ventana.rows;
  /** The chat's photos for the viewer: the full file and the resolved author. */
  const openRef = useRef<(seq: number) => void>(() => undefined), viewable = useSharedForViewer(ventana.messages, openRef);
  const chatPhotos = useMemo(
    () => fotosDelChat(viewable.messages, { yo: credential.userId, esGrupo: esGrupoChat, nombres: nombresDelGrupo, nombreDelChat: chatName }),
    [viewable.messages, credential.userId, esGrupoChat, nombresDelGrupo, chatName]
  );
  const { open: openPdf, openAsPdf, viewer: pdfViewer } = usePdfViewer(viewable.messages, encrypted ? undefined : { chatId, jwt: credential.jwt });

  const bandsHeight = useRef(0);
  const { divisorSeq, noLeidos: noLeidosAlAbrir, irAlInicio, placedLate } = useDivisorNoLeidos({ rows, yo: credential.userId, noLeidos: unread, leidoHasta: readSeq, listaRef, coverTop: bandsHeight });
  const openingHold = useOpeningHold({ detailReady: !esGrupoChat || grupo.detailReady, unread, readSeq, messages, lastSeqAtOpen: lastSeqInicial, serverPageReady });

  const releaseRef = useRef<() => void>(() => undefined);
  const { alTocarCita, alAbrir, saltarA, resaltado, anchor } = useIrAMensaje({ rows, listaRef, irASeq, requestedAt, irAlInicio, onNoEsta: ventana.alNoEstar, releaseFromEnd: () => releaseRef.current() });
  const fijar = useFijarMensajes({
    chatId,
    jwt: credential.jwt,
    workspaceId,
    pinnedFromEntry,
    puedeFijar: esBorrador || grupo.may(credential.userId, 'pinMessages'),
    textoLocal: (seq) => messages.find((uno) => uno.seq === seq)?.body,
    nombreDe,
    fotoDe: (id) => fotosDelGrupo.get(id),
    onIr: (seq) => saltarA(seq, 'Ese mensaje está más arriba: sube para cargarlo.'),
    onError: setMediaError,
  });

  // Buscar dentro del chat (FL9): sobre lo que se ve —sin lo «eliminado para mí»—.
  const visibleForSearch = useMemo(() => withoutHidden(messages, ocultos), [messages, ocultos]);
  // A match above the drawn rows opens its window (pending 44): scrolling alone did nothing (E2E, 22/10).
  const busqueda = useBuscarEnChat({ mensajes: visibleForSearch, irA: (seq) => saltarA(seq, 'No se pudo abrir ese mensaje.') });
  const menuKind = esBorrador ? 'notes' : chatName.startsWith('# ') ? 'channel' : esGrupoChat ? 'group' : 'direct';
  // José 18/11: a chat's links by category, behind its own switch (any notes chat, 1:1 or channel since 30/11).
  const notesLinks = useNotesLinks({ chatId, jwt: credential.jwt, userId: credential.userId, kind: esBorrador ? 'notas' : esGrupoChat ? 'group' : 'direct', name: nombreVisible, sorted: linksSorted, onError: setMediaError });
  const headerMenu = useChatHeaderMenu({ chatId, jwt: credential.jwt, kind: menuKind, onDetail: (section) => (setDetailSection(section ?? null), setVerDetalle(true)), onSearch: busqueda.abrir, onError: setMediaError, linksSorted: notesLinks.enabled, onLinkSorting: notesLinks.toggleSorting });

  useAtrasDelChat(
    { haySeleccion: seleccion.enSeleccion, buscando: busqueda.activo, editando: respuesta.editando !== null, respondiendo: respuesta.respondiendoA !== null },
    { soltarSeleccion: seleccion.soltar, cerrarBusqueda: busqueda.cerrar, cancelarEdicion: respuesta.cancelarEdicion, cancelarRespuesta, volver: onBack }
  );

  /** Las citas, una vez por cambio de mensajes (antes un `find` por fila y por render). */
  const citados = useMemo(
    () =>
      citadosPorSeq(
        ventana.messages,
        { yo: credential.userId, esGrupo: esGrupoChat, nombreDelOtro: nombreVisible, nombres: nombresDelGrupo },
        previewDeMensaje
      ),
    [ventana.messages, credential.userId, esGrupoChat, nombreVisible, nombresDelGrupo]
  );
  // «Ponme al día» con sentido: 10 o más mensajes ajenos de verdad (José, 18/10).
  const catchUpUnread = useMemo(() => catchUpCount(messages, unread, credential.userId), [messages, unread, credential.userId]);
  const [leyoHastaElFinal, setLeyoHastaElFinal] = useState(false);
  const leidoHasta = Math.max(othersReadSeq, othersRead);
  const entregadoHasta = Math.max(othersDeliveredSeq, othersDelivered);
  // En refs: `alVerImagen` tiene que ser estable (las burbujas son `memo`).
  const chatPhotosRef = useRef(chatPhotos);
  chatPhotosRef.current = chatPhotos;
  const mensajesRef = useRef(messages);
  mensajesRef.current = messages;
  /**
   * Tapping a photo, a video or a file. What has a thumbnail goes to the viewer; a document WITHOUT one (Word,
   * Excel, zip: lila only makes it for a PDF) did nothing on a tap (FL8). A file offers «Abrir» with an app of the
   * phone or «Descargar» to Downloads (José 17/11).
   */
  const alVerImagen = useCallback((seq: number) => {
    if (openPdf(seq)) return;
    if (chatPhotosRef.current.some((foto) => foto.seq === seq)) return setViendoSeq(seq);
    const message = mensajesRef.current.find((m) => m.seq === seq) ?? viewable.find(seq);
    if (!message?.media?.url) return;
    offerFileActions({ url: message.media.url, cuando: new Date(message.at), mime: message.media.mime, seq, nombre: message.media.fileName }, setMediaError);
  }, [openPdf, viewable.find]);
  openRef.current = alVerImagen;
  const { alResponder } = respuesta;
  const alFallido = useMensajeFallido(archivosEnCola);

  const reacciones = useReaccionesEnPantalla({ mensajes: ventana.messages, reaccionar, yo: credential.userId, nombres: nombresDeReacciones, fotos: fotosDelGrupo, alReaccionar: seleccion.soltar });
  // Una fila, estable mientras no cambien mensajes ni acuses: un mensaje nuevo dibuja SU burbuja (FL2).
  const saludar = useCallback(() => void alEnviar('👋'), [alEnviar]);
  // Someone's photo or name in the chat: their card, with «Enviar mensaje» (José, 25/10/2026).
  const personCard = usePersonCard({ jwt: credential.jwt, myUserId: credential.userId, spaceId: workspaceId, chatId });
  const showPerson = useCallback(
    (userId: string) =>
      personCard.show(personOfMember({ member: grupo.members.find((one) => one.id === userId) ?? { id: userId }, displayName: nombresDelGrupo.get(userId), pill: grupo.roles.get(userId), isMe: userId === credential.userId })),
    [personCard.show, grupo.members, grupo.roles, nombresDelGrupo, credential.userId]
  );
  const { dibujarFila, cells, reply: responder, flat } = useDibujarFila({
    chatId, rows,
    yo: credential.userId,
    jwt: credential.jwt,
    encrypted: Boolean(encrypted),
    esGrupo: esGrupoChat,
    nombres: nombresDelGrupo,
    fotos: fotosDelGrupo, roles: grupo.roles, workspaceId,
    leidoHasta,
    entregadoHasta,
    divisorSeq,
    noLeidosAlAbrir,
    citados,
    seleccion: seleccion.store,
    resaltado,
    seqBuscado: busqueda.seqActual,
    onVerImagen: alVerImagen,
    onSeleccionar: seleccion.alternar,
    onResponder: alResponder,
    onFallido: alFallido,
    onTocarCita: alTocarCita,
    onAbrirHilo: hilos.abrir, onResponderEnHilo: encrypted ? undefined : hilos.escribirEn,
    hiloConNuevas: hilos.hiloConNuevas,
    onReaccionar: reacciones.elegir,
    onMasEmojis: reacciones.masEmojis,
    onVerReacciones: reacciones.verReacciones,
    destacados: destacados.seqs, onGreet: saludar,
    onShowPerson: showPerson,
  });

  const messageMenu = useMessageMenu({ chatId, chosen: seleccion.mensajes, flat, myUserId: credential.userId, jwt: credential.jwt, encrypted: Boolean(encrypted), onReact: reacciones.elegir, onMore: reacciones.masEmojis, openThread: hilos.abrir, clearSelection: seleccion.soltar });
  // The detail, the thread, the viewer, the sheets and the modals mount the FIRST time they open and stay (FL12, §49 #13; José 14/12).
  const used = useFirstUse({ detalle: verDetalle, hilo: hilos.abierto !== null, visor: viendoSeq !== null, adjuntar: attachOpen, fotos: fotosElegidas.length > 0, camara: camara.abierta, programar: programados.visible, crear: creando !== null });
  // Lo que la barra sube MENOS que el teclado: su margen de navegación queda tapado (20/10, sin salto de layout).
  const sinSubir = margenes.pie - MARGEN_CON_TECLADO;

  useAlAbrirElChat({ hayContenido: rows.length > 0, mensajes: messages, lastSeqInicial, markRead });

  return (
    <SpaceEmojisProvider jwt={credential.jwt} spaceId={workspaceId}><OfficePdfProvider enabled={!encrypted} viewOnly={whatsappGroup} chatId={chatId} jwt={credential.jwt} onError={setMediaError} onViewPdf={openAsPdf}><OverlayHost><View style={{ flex: 1, backgroundColor: colores['fondo-chat'] }} testID="pantalla-chat">
      {/* Beside the list the chat comes in from the right (`ChatOpeningMotion`); the header folds as the history scrolls under it (`HeaderFold`). */}
      <ChatPushIn><HeaderFoldProvider>
      {/* La cabecera queda FUERA de lo que sube con el teclado y por encima: la conversación pasa por debajo. */}
      <View style={{ zIndex: 2, elevation: 2, display: channelWork.fullScreen ? 'none' : 'flex' }}>
      {/**
       * Con un mensaje seleccionado, la cabecera se REEMPLAZA por la barra de
       * acciones — no se apila encima. Es lo que hace WhatsApp: mientras estás
       * eligiendo qué borrar, el nombre y las llamadas no sirven de nada, y dos
       * barras a la vez empujan la conversación fuera de la pantalla.
       */}
      {seleccion.enSeleccion ? (
        <SeleccionDeMensaje
          mensajes={seleccion.mensajes}
          chatId={chatId}
          jwt={credential.jwt}
          yo={credential.userId}
          chatSecreto={Boolean(encrypted)}
          selfChat={otherUserId === credential.userId}
          appCardsIDelete={soyAdminDelGrupo ? grupo.appIds : undefined}
          onCancelar={seleccion.soltar}
          onResponder={(seq) => {
            const elegido = seleccion.mensajes.find((uno) => uno.seq === seq);
            if (elegido) responder(seq, previewDeMensaje(elegido), elegido.senderId === credential.userId);
          }}
          onEliminarParaTodos={eliminar}
          onEliminarParaMi={ocultar}
          onEditar={respuesta.empezarEdicion}
          onError={setMediaError}
          puedeFijar={esBorrador || grupo.may(credential.userId, 'pinMessages')}
          fijados={fijar.seqsFijados}
          onFijar={fijar.pedirFijar}
          onDesfijar={(seq) => void fijar.desfijar(seq)}
          onAbrirHilo={encrypted ? undefined : hilos.abrir}
          destacados={encrypted ? undefined : destacados}
          nombreDe={nombreDe}
          appIds={grupo.appIds}
          onGuardarEnDrive={encrypted ? undefined : driveSave.onSave}
          onEnviarAlGrupo={encrypted ? undefined : channelWork.whatsapp.sendToGroup}
          onAgregarAlInforme={encrypted ? undefined : reportPhotos.onAdd}
        />
      ) : busqueda.activo ? (
        <BuscadorDelChat
          consulta={busqueda.consulta}
          onConsulta={busqueda.setConsulta}
          posicion={busqueda.posicion}
          total={busqueda.total}
          onAnterior={busqueda.anterior}
          onSiguiente={busqueda.siguiente}
          onCerrar={busqueda.cerrar}
        />
      ) : (
        <EncabezadoDelChat
          nombre={nombreVisible}
          foto={fotoVisible}
          secreto={Boolean(encrypted)}
          borrador={esBorrador} debtPerson={debtChat.person}
          conectado={connected}
          subtitulo={channelWork.client ? clientHeaderSubtitle(grupo.members.length) : subtitulo} grupo={esGrupoChat} cliente={Boolean(channelWork.client)}
          otroEscribe={otroEscribe}
          puedeLlamar={esGrupoChat ? !encrypted && !fueraDelGrupo : Boolean(otherUserId) && grupo.roles.get(otherUserId ?? '')?.role !== 'app'}
          onVolver={onBack} app={appId ? { appId, spaceId: workspaceId, jwt: credential.jwt } : undefined}
          onAbrirDetalle={() => setVerDetalle(true)}
          onLlamar={(conVideo) => (esGrupoChat ? callGroup(chatId, nombreVisible, conVideo) : llamar(chatId, chatName, conVideo))}
          onProgramarLlamada={() => setCreando('scheduled-call')} onEnlaceDeLlamada={() => offerCallLink({ jwt: credential.jwt, chatId, chatName: nombreVisible })}
          menu={headerMenu} prospectHeader={prospectDoor.header} links={notesLinks.button}
        />
      )}

      {debtChat.card}{prospectDoor.strip}{fijar.franja}{esGrupoChat ? <GroupCallStrip chatId={chatId} chatName={nombreVisible} me={credential.userId} /> : null}{channelWork.tabs}{visitDoor.strip}<ContactNoteBanner chatId={chatId} jwt={credential.jwt} note={grupo.contactNote} />
      </View>
      <ChatKeyboardArea style={{ flex: 1, zIndex: 1 }}><VoiceLight />
      {fijar.hoja}{channelWork.panel}

      {encrypted || esBorrador ? null : <BirthdayCard chatId={chatId} chatName={chatName} isGroup={esGrupoChat} me={credential.userId} messages={messages} names={nombresDelGrupo} photos={fotosDelGrupo} onReact={(emoji) => void send(emoji)} onGreet={(text) => composerRef.current?.insertEmoji(text)} />}
      {used.crear ? <CrearDesdeElChat creando={creando} credential={credential} chat={{ id: chatId, name: chatName, kind: esBorrador ? 'notas' : esGrupoChat ? 'group' : 'direct' }} onCerrar={() => setCreando(null)} /> : null}
      {used.programar ? <ProgramarMensajeModal visible={programados.visible} texto={programados.texto} onProgramar={programados.programar} onCerrar={programados.cerrar} /> : null}
      {programados.aviso ? (
        <View className="mx-4 mb-1 rounded-lg bg-primary/[0.10] px-3 py-2" testID="aviso-programado">
          <Text className="text-[12px] text-primary">🗓️ Programado. {programados.aviso}.</Text>
        </View>
      ) : null}
      {falloCifrado ? (
        <Text className="px-4 pb-1 text-sm text-error" testID="error-cifrado">
          No se pudo cifrar el mensaje. No se envió.
        </Text>
      ) : null}

      {/* En un chat cifrado NO hay «ponme al día»: Lila no puede leerlo. Its band reserves its place from the start. */}
      {encrypted ? <SecretChatBanner session={secreto} /> : null}
      {/* The other bands float over the top of the list (José 12/12): arriving late, they pushed the conversation down. */}
      <View className="flex-1"><View pointerEvents="box-none" className="absolute left-0 right-0 top-0 z-10" onLayout={(event) => { bandsHeight.current = event.nativeEvent.layout.height; }}>
      {encrypted ? null : <CatchUpBanner chatId={chatId} credential={credential} unread={catchUpUnread} leido={leyoHastaElFinal} sinceSeq={readSeq} />}
      {encrypted || hilos.abierto !== null ? null : (
        <ThreadRepliesBanner threads={hilos.withNewReplies} rootText={(root) => messages.find((one) => one.seq === root)?.body} nameOf={(id) => nombresDeReacciones.get(id)} onOpen={hilos.abrir} />
      )}
      </View>
      <AccionesDeTarjetaContext.Provider value={accionesDeTarjeta}><NoteLinksContext.Provider value={notesLinks.bubble}><DriveChipContext.Provider value={driveSave.chipContext}><ReportChipContext.Provider value={reportPhotos.chipContext}><WhatsappMarkContext.Provider value={channelWork.whatsapp.marks}>
        <ListaDeMensajes
          listaRef={listaRef}
          rows={rows} cells={cells} mensajes={messages}
          yo={credential.userId} chatId={chatId} readSeqAtOpen={readSeq ?? 0} holdPosition={busqueda.activo || resaltado !== null} releaseRef={releaseRef} anchor={anchor}
          dibujarFila={dibujarFila}
          onListo={ventana.placement(alAbrir, (seq) => saltarA(seq, ''))} placedAwayLate={placedLate} ventana={ventana.list}
          onCargarAnteriores={ventana.inWindow ? ventana.loadOlder : () => void cargarAnteriores()}
          cargandoAnteriores={cargandoAnteriores}
          hayAnteriores={ventana.inWindow ? ventana.hasOlder : hayAnteriores}
          onLlegoAlFinal={() => setLeyoHastaElFinal(true)}
          sinSubir={sinSubir} hold={openingHold}
          pie={escribiendo.size > 0 && !ventana.inWindow ? <TypingRow ids={[...escribiendo]} faceOf={(id) => fotosDelGrupo.get(id) ?? (id === otherUserId ? fotoVisible : undefined)} nameOf={(id) => nombresDelGrupo.get(id) ?? chatName} /> : null}
        />
      </WhatsappMarkContext.Provider></ReportChipContext.Provider></DriveChipContext.Provider></NoteLinksContext.Provider></AccionesDeTarjetaContext.Provider>{reportPhotos.toast}</View>

      <ChatBottom coveredMargin={sinSubir} composerRef={composerRef} chat={{ jwt: credential.jwt, id: chatId, name: nombreVisible, withStickers: !encrypted, onWink: fun.onWink, onNudge: fun.onNudge }}>
      {mediaError ? (
        <Text className="px-4 pb-1 text-sm text-error" testID="error-media">
          {mediaError}
        </Text>
      ) : null}{callBack.overlay}

      <ProgramadosDelChat pendientes={programados.pendientes} onCancelar={programados.cancelar} />
      {esBorrador ? null : <ChatQueue jwt={credential.jwt} chatId={chatId} onOpen={(seq) => saltarA(seq, 'Esa tarjeta está más arriba: sube para cargarla.')} />}

      {/* La barra de escribir: su composición (la píldora con emoji, clip y cámara; UN botón afuera) se explica en `Composer`. */}{channelWork.note}{prospectDoor.composerNote}
      {fueraDelGrupo || grupo.sendLock(credential.userId) ? (
        <ComposerLocked bottomInset={margenes.pie} text={fueraDelGrupo ? null : grupo.sendLock(credential.userId)} />
      ) : (
        <Composer
          ref={composerRef}
          chatId={chatId}
          ownLila={!encrypted && ownLila?.chatId === chatId ? ownLila.appId : undefined}
          talkOn={Boolean(ownLila)}
          respondiendoA={respuesta.respondiendoA}
          onCancelarRespuesta={cancelarRespuesta}
          editando={respuesta.editando}
          onCancelarEdicion={respuesta.cancelarEdicion}
          onEditar={respuesta.guardarEdicion}
          subiendo={false}
          margenPie={margenes.pie}
          onAdjuntar={encrypted ? pickFromGallery : alAdjuntar} onPasteImage={pastePhoto}
          staged={staged}
          onCamara={alCamara} onEscribiendo={avisarEscribiendo}
          jwt={credential.jwt} conVistaPrevia={!encrypted}
          miembros={mencionables} onOutsideMentions={outsideMentions.notify} notice={outsideMentions.banner} commands={encrypted ? undefined : commands} onStartVisit={visitDoor.startVisit} myName={credential.name ?? undefined} where={workspaceId && esGrupoChat && !appId && !encrypted && nombreVisible ? channelTag(nombreVisible) : undefined}
          onEnviar={alEnviar} flies={!flat}
          onProgramar={programados.abrir}
          onNotaDeVoz={alNotaDeVoz}
          // Chat secreto: sin clave no se manda nada; con clave, solo texto.
          modoSecreto={encrypted ? (sesionLista ? 'sealed' : 'bloqueado') : undefined}
        />
      )}
      <SendFlightLayer me={credential.userId} /></ChatBottom>{driveSave.sheet}{reportPhotos.sheet}

      {used.camara ? <ChatCamera visible={camara.abierta} nombreDelChat={nombreVisible} onEnviar={(lista, opciones) => void camara.enviar(lista, opciones)} onGaleria={camara.aLaGaleria} onCerrar={camara.cerrar} /> : null}
      {used.fotos ? <EnviarFotos fotos={fotosElegidas} onCancelar={cerrarFotos} onEnviar={(lista, opciones) => void alEnviarFotos(lista, opciones)} /> : null}
      {used.hilo ? (<HiloScreen
        raiz={hilos.raiz} highlightReply={highlightReply} focusInput={hilos.focusInput}
        lane={hilos.carril ?? undefined} onOpenThread={hilos.abrir}
        chatId={chatId}
        chatName={chatName}
        yo={credential.userId} jwt={credential.jwt}
        esGrupo={esGrupoChat}
        nombres={nombresDelGrupo}
        fotos={fotosDelGrupo} roles={grupo.roles} workspaceId={workspaceId}
        respuestas={hilos.respuestas} repliesReady={hilos.remoteLoaded}
        pendientes={hilos.threadPending}
        leidoHasta={leidoHasta}
        entregadoHasta={entregadoHasta}
        mencionables={mencionables} onOutsideMentions={outsideMentions.notify} notice={outsideMentions.banner}
        onEnviar={(texto, enElChat, menciones) => send(texto, undefined, menciones, { de: hilos.abierto!, enElChat })}
        reaccionar={reaccionar} editar={editar} onDelete={eliminar}
        onCerrar={hilos.cerrar} runLine={runLine} onFailed={alFallido} whatsapp={encrypted ? undefined : channelWork.whatsapp}
      />) : null}
      {reacciones.hojas}{messageMenu}
      {used.adjuntar ? (<AttachSheet
        visible={attachOpen} onClose={() => setAttachOpen(false)}
        onPickMedia={pickMedia}
        onPickGallery={() => void pickFromGallery()}
        onCreateEvent={() => setCreando('event')}
        onCreatePoll={() => setCreando('poll')} onCreateChecklist={encrypted ? undefined : () => setCreando('checklist')}
        // 20/10: también en un 1:1 y en un borrador; en un grupo, sus admins. No en un chat secreto.
        onCreateReminder={!encrypted && (!esGrupoChat || soyAdminDelGrupo) ? () => setCreando('reminder') : undefined}
        onPickFile={() => void pickFile()} onShareContact={clipSharing.onShareContact} onShareLocation={clipSharing.onShareLocation}
      />) : null}
      {clipSharing.sheet}
      {used.visor ? (<VisorDelChat fotos={chatPhotos} viendoSeq={viendoSeq} onCambiar={setViendoSeq} onEliminar={eliminar} onError={setMediaError} onOpenPdf={openPdf}
        gifSticker={encrypted ? undefined : { jwt: credential.jwt, chatId }} forward={{ chatId, jwt: credential.jwt, secret: Boolean(encrypted) }}
      />) : null}
      {pdfViewer}
      {personCard.element}
      {used.detalle ? (
      <ChatDetailScreen
        visible={verDetalle}
        openAt={detailSection}
        chatId={chatId}
        chatName={nombreVisible}
        workspaceId={workspaceId}
        credential={credential}
        mensajes={messages}
        onInfoCambiada={(info) => setInfoPropia((antes) => ({ ...antes, ...info }))}
        onCerrar={() => (setVerDetalle(false), setDetailSection(null))}
        onSalio={() => {
          setVerDetalle(false);
          // Y afuera del chat: ya no es suyo.
          onBack();
        }}
        onLlamar={otherUserId ? (video) => llamar(chatId, chatName, video) : esGrupoChat && !encrypted && !fueraDelGrupo && !prospectDoor.header ? (video) => callGroup(chatId, nombreVisible, video) : undefined}
        onVerImagen={(seq, shared) => (setVerDetalle(false), shared ? viewable.show(seq, shared) : alVerImagen(seq))}
        onBuscar={() => {
          setVerDetalle(false);
          busqueda.abrir();
        }}
        tarjetas={<ChatInfoCards chatId={chatId} jwt={credential.jwt} yo={credential.userId} encrypted={Boolean(encrypted)} pinned={{ fijados: fijar.fijados, textoDe: fijar.textoDe, onVerTodos: () => { setVerDetalle(false); fijar.verTodos(); } }} nameOf={nombreDe} starredCount={destacados.seqs.size} onGoTo={(seq) => { setVerDetalle(false); alTocarCita(seq); }} />}
      />
      ) : null}
    </ChatKeyboardArea>
      </HeaderFoldProvider></ChatPushIn>
    {visitDoor.screen}{notesLinks.screen}{prospectDoor.screen}{debtChat.screens}
    </View></OverlayHost></OfficePdfProvider></SpaceEmojisProvider>
  );
}

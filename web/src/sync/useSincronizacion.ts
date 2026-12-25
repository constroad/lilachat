import { buildActionOutboxItem, buildLocationOutboxItem, isActionKind, isHttpKind, type LiveLocation, type OutboxItem, type SharedLocation } from '@lilachat/shared';
import { markBoot } from '../boot/bootTrace';
import { useRetryUntilLoaded } from './firstLoadRetry';
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { showBrowserNoticeIfHidden } from '../notify/browserNotice';
import type { Socket } from 'socket.io-client';
import { api } from '../api';
import { crearUltimaGana } from './ultimaGana';
import { ignoreClosedBase, usableBase, type BaseLocal } from '../local/baseLocal';
import { descartarEnvio, drenarCola, encolarEnvio, reintentarEnvio, retryBlockRefusedSends } from '../local/colaDeEnvio';
import { applyBotMarks, applyDriveCopy, applyLinkCard, applyReportCopies, aplicarBorrado, aplicarEdicion, aplicarEntrante, aplicarReacciones, aplicarResumenDeHilo, guardarChats, guardarPagina } from '../local/mensajesLocales';
import type { ChatMessage, ChatSummary } from '../chat/types';
import { sendActionBySocket, enviarPorSocket, pedirSincronizacion, type ResultadoDeAccion } from './envioPorSocket';
import { sendNudgeBySocket, sendWinkBySocket } from './envioPorSocket';
import { sendQueuedByHttp } from './sendQueuedByHttp';
import { openQueueDoor } from '../local/queueDoor';
import { hideManyLocally, ocultar } from '../local/ocultos';
import { aplicarAcuseALista, aplicarBorradoALista, aplicarEdicionALista, aplicarMensajeALista, aplicarReaccion, debeAvisarEscribiendo, type AcuseEnVivo, type CursoresEnVivo, type MencionEnMensaje, type Reaccion } from '@lilachat/shared';
import type { BotCard, GalleryItem } from '@lilachat/shared';
import type { WinkId } from '@lilachat/shared';
import { cambiarFila } from '../local/listaLocal';
import { sincronizar } from './sincronizar';
import { anotarEnvio } from '../chat/reenviar/frecuenciasDeEnvio';
import { debeSonarEnLaWeb, sonarMensaje } from '../sonidos/sonidoDeMensaje';
import { isSpaceChat } from '../spaces/spaceCache';
import { subscribeMessageLink } from '../chat/links/linkNotesStore';
import { drainDriveSaves, subscribeDriveCopy } from '../chat/driveSave/driveSaveStore';
import { drainReportPhotos, subscribeReportCopies } from '../chat/reportPhotoSave/reportPhotoStore';
import { subscribeBotMarks } from '../chat/botMarks/botMarksStore';
import { newestPageOnce } from '../chat/chatWarmup';

/** Una página del historial: lo que entra en pantalla y algo más. */
export const TAMANO_DE_PAGINA = 50;
/** Varios eventos seguidos (acuses, mensajes) piden la lista UNA vez. */
const ESPERA_PARA_RECARGAR_MS = 300;

type Params = {
  base: BaseLocal | null;
  yo: string;
  jwt: string;
  socket: MutableRefObject<Socket | null>;
  conectado: boolean;
  manejar401: () => Promise<string | null>;
  /** El chat abierto: lo que llega ahí, con la pestaña a la vista, ya se lee. */
  chatAbierto?: string | null;
  /** A queued reaction, edit or delete the server refused for good: the screen says why (José 18/12). */
  alFallarAccion?: (motivo: string) => void;
};

/**
 * El puente entre la red y la base local (W1). La pantalla nunca espera a la
 * red: lee la base, y esto la mantiene al día.
 * - Al conectar: ponerse al día por cursor, mandar la cola y pedir la lista.
 * - Los eventos del socket escriben en la base.
 * - Enviar = encolar y drenar; sin red queda en la cola (IndexedDB) y sale al
 *   volver la red, el socket o la pestaña.
 */
export function useSincronizacion({ base, yo, jwt, socket, conectado, manejar401, chatAbierto = null, alFallarAccion }: Params) {
  const cargas = useMemo(crearUltimaGana, []);
  /** How many chats the server said I have, after the first good load (the welcome e-01 waits for it). */
  const [chatsDelServidor, setChatsDelServidor] = useState<number | null>(null);
  /** The server's list, shown until the local base has written it (`shownChats`). */
  const [serverChats, setServerChats] = useState<ChatSummary[] | null>(null);
  /** Whether it got the list: the first load asks again by itself until it does. */
  const loadList = useCallback(async (): Promise<boolean> => {
    if (!base || !jwt) return false;
    const turno = cargas.empezar();
    const respuesta = await api<{ chats: ChatSummary[] }>('/chats', { jwt });
    // Una recarga que ya no es la última trae el estado de antes: no escribe.
    if (!respuesta.ok) {
      markBoot('list-failed');
      if (respuesta.status === 401) await manejar401();
      return false;
    }
    markBoot('list-fetched');
    setChatsDelServidor(respuesta.data.chats.length);
    if (!cargas.vigente(turno)) return true;
    setServerChats(respuesta.data.chats);
    await guardarChats(await usableBase(base), respuesta.data.chats).catch(ignoreClosedBase);
    markBoot('list-saved');
    return true;
  }, [base, jwt, manejar401, cargas]);
  const reloadChats = useCallback(async () => {
    await loadList();
  }, [loadList]);

  const recargarPronto = useRecargaAgrupada(reloadChats);
  const drenar = useDrenado(base, yo, socket, jwt, alFallarAccion);

  useRetryUntilLoaded(loadList, Boolean(base && jwt));

  useEffect(() => {
    if (!conectado || !base) return;
    void (async () => {
      await sincronizar({ base, pedir: (cursores) => pedirSincronizacion(socket.current, cursores) });
      // An unblock while this tab was closed: what the block refused goes again (Aracely 24/12).
      await retryBlockRefusedSends(base);
      await drenar();
      await reloadChats();
    })().catch(ignoreClosedBase);
  }, [conectado, base, socket, drenar, reloadChats]);

  const eventos = useEventosEnVivo({ base, yo, chatAbierto, recargarPronto, drenar });

  // José 18/11: `msg.link` rewrites the stored card, so the bubble of a notes chat redraws from the local base.
  useEffect(() => {
    if (!base) return undefined;
    return subscribeMessageLink((change) => void applyLinkCard(base, change).catch(ignoreClosedBase));
  }, [base]);

  // José 22/12: a Drive copy (the server's, or one this page wrote) redraws the bubble; back online, what waited goes.
  useEffect(() => {
    if (!base) return undefined;
    return subscribeDriveCopy((change) => void applyDriveCopy(base, change).catch(ignoreClosedBase));
  }, [base]);
  useEffect(() => {
    if (conectado && jwt) void drainDriveSaves(jwt);
  }, [conectado, jwt]);

  // José 23/12: the reports a photo went to (the server's, or what this page wrote); back online, what waited goes.
  useEffect(() => {
    if (!base) return undefined;
    return subscribeReportCopies((change) => void applyReportCopies(base, change).catch(ignoreClosedBase));
  }, [base]);
  useEffect(() => {
    if (conectado && jwt) void drainReportPhotos(jwt);
  }, [conectado, jwt]);

  // José 25/12: a bot's status marks on a message redraw its bubble from the local base.
  useEffect(() => {
    if (!base) return undefined;
    return subscribeBotMarks((change) => void applyBotMarks(base, change).catch(ignoreClosedBase));
  }, [base]);

  const acciones = useAccionesDelChat({ base, jwt, yo, socket, drenar, cargarChats: reloadChats });
  const avisarEscribiendo = useAvisoDeEscribiendo(socket);
  return { eventos, cargarChats: reloadChats, chatsDelServidor, serverChats, invalidarCargas: cargas.invalidar, avisarEscribiendo, ...acciones };
}

/** What the socket says, written into the local base and the chat list (the handlers `useSocket` calls). */
function useEventosEnVivo({ base, yo, chatAbierto, recargarPronto, drenar }: { base: BaseLocal | null; yo: string; chatAbierto: string | null; recargarPronto: () => void; drenar: () => Promise<void> }) {
  const abiertoRef = useRef(chatAbierto);
  abiertoRef.current = chatAbierto;
  /** Lo que cada miembro acusó en vivo, por chat (el mínimo de un grupo lo necesita). */
  const cursores = useRef<CursoresEnVivo>(new Map());
  const eventos = useMemo(() => {
    // La fila cambia acá, con las reglas de shared (auditoría 19/10: antes cada
    // evento pedía la lista entera). Un chat que no está sí la pide.
    const enLaFila = (chatId: string, cambiar: Parameters<typeof cambiarFila>[2]) =>
      // A chat of a space is not a new conversation of the personal list (22/10: it reloaded for every channel message).
      base && void cambiarFila(base, chatId, cambiar).then((estaba) => !estaba && !isSpaceChat(chatId) && recargarPronto());
    const visibleAbierto = () => (document.visibilityState === 'visible' ? abiertoRef.current : null);
    return {
      onMessage: (mensaje: ChatMessage) => {
        if (base) void aplicarEntrante(base, mensaje);
        enLaFila(mensaje.chatId, (chats) => aplicarMensajeALista(chats, mensaje, yo, visibleAbierto()));
        void sonarSiCorresponde(base, mensaje, yo, abiertoRef.current);
        void showBrowserNoticeIfHidden(base, mensaje, yo);
      },
      onReceipt: (acuse: AcuseEnVivo & { chatId: string }) => enLaFila(acuse.chatId, (chats) => aplicarAcuseALista(chats, acuse, yo, cursores.current)),
      onBorrado: (dato: { chatId: string; seq: number }) => {
        const ahora = new Date().toISOString();
        if (base) void aplicarBorrado(base, { ...dato, deletedAt: ahora });
        enLaFila(dato.chatId, (chats) => aplicarBorradoALista(chats, dato, ahora));
      },
      onEditado: (dato: { chatId: string; seq: number; body: string; editedAt?: string; card?: BotCard; files?: GalleryItem[]; location?: LiveLocation; clientRef?: { visitId?: string } }) => {
        if (base) void aplicarEdicion(base, dato);
        enLaFila(dato.chatId, (chats) => aplicarEdicionALista(chats, dato));
      },
      onCambioDeChat: (dato: { chatId: string }) => {
        recargarPronto();
        // An unblock tells both sides with this (Aracely 24/12): what the block refused in that chat goes again.
        if (base && typeof dato?.chatId === 'string') void retryBlockRefusedSends(base, dato.chatId).then(drenar).catch(ignoreClosedBase);
      },
      onHilo: (dato: { chatId: string; raiz: number; hilo: NonNullable<ChatMessage['hilo']> }) => base && void aplicarResumenDeHilo(base, dato),
      onReacciones: (dato: { chatId: string; seq: number; reacciones: Reaccion[] }) => base && void aplicarReacciones(base, dato),
      onHidden: (dato: { chatId: string; seqs: number[] }) => base && void hideManyLocally(base, dato.chatId, dato.seqs),
    };
  }, [base, yo, recargarPronto, drenar]);
  return eventos;
}

/** Abrir, paginar, enviar, reintentar y descartar. */
function useAccionesDelChat(params: {
  base: BaseLocal | null;
  jwt: string;
  yo: string;
  socket: MutableRefObject<Socket | null>;
  drenar: () => Promise<void>;
  cargarChats: () => Promise<void>;
}) {
  const { base, jwt, yo, socket, drenar, cargarChats } = params;
  /** The open chat's newest page as the server gave it, shown until the base has it (`shownMessages`). */
  const [serverPage, setServerPage] = useState<{ chatId: string; messages: ChatMessage[] } | null>(null);

  /** Una página del server, conciliada con la base. Devuelve si quedan más atrás. */
  const traerPagina = useCallback(
    async (chatId: string, antesDe?: number): Promise<{ hayMas: boolean; ultimo?: ChatMessage } | null> => {
      // Sin JWT (abrió sin red) no se pregunta: la pantalla sale de la base.
      if (!base || !jwt) return null;
      const query = `limit=${TAMANO_DE_PAGINA}${antesDe ? `&beforeSeq=${antesDe}` : ''}`;
      const respuesta = await api<{ messages: ChatMessage[]; lastSeq: number }>(`/chats/${chatId}/messages?${query}`, { jwt });
      if (!respuesta.ok) return null;
      markBoot('messages');
      if (!antesDe) setServerPage({ chatId, messages: respuesta.data.messages });
      // In the base that answers, like the list: reloading inside a chat wrote its page in a stuck one, and the chat said it had no messages (16/12).
      await guardarPagina(await usableBase(base), chatId, respuesta.data.messages, antesDe ? undefined : respuesta.data.lastSeq);
      markBoot('messages-saved');
      if (!antesDe) void pullHidden(base, jwt, chatId);
      return { hayMas: respuesta.data.messages.length >= TAMANO_DE_PAGINA, ultimo: respuesta.data.messages.at(-1) };
    },
    [base, jwt]
  );

  /** Al abrir: la última página y el acuse de leído (por socket, el check azul sale al instante). */
  const abrirChat = useCallback(
    async (chatId: string) => {
      // A row pointed at may have started it already (`chatWarmup.ts`): the same request is shared.
      const pagina = await newestPageOnce(chatId, () => traerPagina(chatId));
      if (pagina?.ultimo) marcarLeido(socket.current, chatId, pagina.ultimo.seq);
      void cargarChats();
      return pagina;
    },
    [traerPagina, socket, cargarChats]
  );

  /** Enviar texto (con respuesta y menciones si las hay): a la cola, y que salga. */
  const enviarTexto = useCallback(
    async (chatId: string, body: string, extra: { replyToSeq?: number; menciones?: MencionEnMensaje[]; hiloDe?: number; enElChat?: boolean } = {}) => {
      if (!base) return;
      await encolarEnvio(base, { clientKey: crypto.randomUUID(), chatId, kind: 'text', body, ...extra, queuedAt: new Date().toISOString(), attempts: 0 });
      // Los «Chats frecuentes» al reenviar salen de acá (20/10).
      anotarEnvio(chatId);
      void drenar();
    },
    [base, drenar]
  );

  // Stickers, GIFs and forwards queue from far away through this door.
  useEffect(() => {
    if (!base) return undefined;
    return openQueueDoor(async (item) => {
      await encolarEnvio(base, item);
      void drenar();
    });
  }, [base, drenar]);

  /** «Enviar ubicación» (José 18/12): to the queue like a text, so without signal it waits with its clock. */
  const sendLocation = useCallback(
    async (chatId: string, location: SharedLocation) => {
      if (!base) return;
      await encolarEnvio(base, buildLocationOutboxItem({ chatId, clientKey: crypto.randomUUID(), location, queuedAt: new Date().toISOString() }));
      void drenar();
    },
    [base, drenar]
  );

  /** The MSN nudge (backlog 3). */
  const sendNudge = useCallback((chatId: string) => sendNudgeBySocket(socket.current, chatId), [socket]);
  /** A wink (José, 21/10). */
  const sendWink = useCallback((chatId: string, wink: WinkId, replyToSeq?: number) => sendWinkBySocket(socket.current, chatId, wink, replyToSeq), [socket]);

  /** Reenviar un texto a varios chats: uno por chat, cada uno con su clave. */
  const reenviar = useCallback(
    async (chatIds: string[], body: string) => {
      if (!base) return;
      for (const chatId of chatIds) {
        await encolarEnvio(base, { clientKey: crypto.randomUUID(), chatId, kind: 'text', body, queuedAt: new Date().toISOString(), attempts: 0 });
      }
      void drenar();
    },
    [base, drenar]
  );

  /**
   * Editing, reacting and deleting for everyone queue like a text (José 18/12): the screen changes at once and
   * the request leaves when there is signal. What the server refuses for good (the 15 minutes passed, the
   * message is gone) comes back through `alFallarAccion`.
   */
  const encolarAccion = useCallback(
    async (chatId: string, kind: 'react' | 'edit' | 'delete', target: { seq: number; emoji?: string | null; body?: string }): Promise<ResultadoDeAccion> => {
      if (!base) return { ok: false, motivo: 'Todavía se está abriendo. Inténtalo de nuevo.' };
      await encolarEnvio(base, buildActionOutboxItem({ chatId, clientKey: crypto.randomUUID(), kind, target }));
      void drenar();
      return { ok: true };
    },
    [base, drenar]
  );
  const editar = useCallback((chatId: string, seq: number, body: string) => encolarAccion(chatId, 'edit', { seq, body }), [encolarAccion]);
  const reaccionar = useCallback((chatId: string, seq: number, emoji: string | null) => encolarAccion(chatId, 'react', { seq, emoji }), [encolarAccion]);
  const eliminarParaTodos = useCallback((chatId: string, seq: number) => encolarAccion(chatId, 'delete', { seq }), [encolarAccion]);

  const eliminarParaMi = useCallback(async (chatId: string, seq: number) => {
    if (base) await ocultar(base, chatId, seq);
    // My other devices hide it too (José, 13/11); offline it stays hidden here and the next one is kept.
    if (jwt) void api(`/chats/${chatId}/ocultos`, { jwt, body: { seqs: [seq] } });
  }, [base, jwt]);

  const reintentar = useCallback(
    async (clientKey: string) => {
      if (!base) return;
      await reintentarEnvio(base, clientKey);
      void drenar();
    },
    [base, drenar]
  );

  const descartar = useCallback(async (clientKey: string) => {
    if (base) await descartarEnvio(base, clientKey);
  }, [base]);

  return {
    abrirChat,
    traerPagina,
    enviarTexto,
    sendLocation,
    sendNudge,
    sendWink,
    reenviar,
    editar,
    reaccionar,
    eliminarParaTodos,
    eliminarParaMi,
    reintentar,
    descartar,
    marcarLeido: (chatId: string, seq: number) => marcarLeido(socket.current, chatId, seq),
    serverPageOf: (chatId: string | null) => (chatId && serverPage?.chatId === chatId ? serverPage.messages : null),
  };
}

function marcarLeido(socket: Socket | null, chatId: string, seq: number): void {
  socket?.emit('read.set', { chatId, seq });
}

/** Sin teclas por esto, «escribiendo» se apaga solo (como la app). */
const APAGAR_ESCRIBIENDO_MS = 3000;

/**
 * Avisar que estoy escribiendo (W2), con la regla de la app: `on: true` una
 * sola vez y `on: false` 3 s después de la ÚLTIMA tecla. Sin eso, o no se
 * apaga nunca, o sale un evento por letra.
 */
function useAvisoDeEscribiendo(socket: MutableRefObject<Socket | null>): (chatId: string) => void {
  const encendidoEn = useRef<string | null>(null);
  /** Cuándo se mandó el último `on:true`: se renueva (`debeAvisarEscribiendo`, auditoría 19/10). */
  const ultimoAviso = useRef<number | null>(null);
  const apagar = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (apagar.current) clearTimeout(apagar.current);
  }, []);
  return useCallback(
    (chatId: string) => {
      if (encendidoEn.current !== chatId) {
        if (encendidoEn.current) socket.current?.emit('typing', { chatId: encendidoEn.current, on: false });
        encendidoEn.current = chatId;
        ultimoAviso.current = null;
      }
      const ahora = Date.now();
      if (debeAvisarEscribiendo({ ultimoAviso: ultimoAviso.current, ahora })) {
        ultimoAviso.current = ahora;
        socket.current?.emit('typing', { chatId, on: true });
      }
      if (apagar.current) clearTimeout(apagar.current);
      apagar.current = setTimeout(() => {
        encendidoEn.current = null;
        ultimoAviso.current = null;
        socket.current?.emit('typing', { chatId, on: false });
      }, APAGAR_ESCRIBIENDO_MS);
    },
    [socket]
  );
}

/** Una sola recarga por ráfaga de eventos. */
function useRecargaAgrupada(recargar: () => Promise<void>): () => void {
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (espera.current) clearTimeout(espera.current);
  }, []);
  return useCallback(() => {
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => void recargar(), ESPERA_PARA_RECARGAR_MS);
  }, [recargar]);
}

/**
 * Drenar la cola, y volver a intentar solo: al volver la red o la pestaña, y
 * con el tiempo que diga el motor si quedó algo — nunca con la pestaña oculta.
 */
function useDrenado(base: BaseLocal | null, yo: string, socket: MutableRefObject<Socket | null>, jwt: string, alFallarAccion?: (motivo: string) => void): () => Promise<void> {
  const reintento = useRef<ReturnType<typeof setTimeout> | null>(null);

  const drenar = useCallback(async () => {
    if (!base || !yo) return;
    if (reintento.current) clearTimeout(reintento.current);
    // A location, sticker, GIF or forward leaves over HTTP and a reaction, edit or delete by its own event, all in
    // their place in the line (José 18/12).
    const deliver = (item: OutboxItem) => (isHttpKind(item.kind) ? sendQueuedByHttp(jwt, item) : isActionKind(item.kind) ? sendActionBySocket(socket.current, item) : enviarPorSocket(socket.current, item));
    const { reintentarEn } = await drenarCola({ base, yo, enviar: deliver, alFallarAccion });
    if (reintentarEn && document.visibilityState === 'visible') {
      reintento.current = setTimeout(() => void drenar(), reintentarEn);
    }
  }, [base, yo, socket, jwt, alFallarAccion]);

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') void drenar();
    };
    window.addEventListener('online', alVolver);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.removeEventListener('online', alVolver);
      document.removeEventListener('visibilitychange', alVolver);
      if (reintento.current) clearTimeout(reintento.current);
    };
  }, [drenar]);

  return drenar;
}

/** El sonido de un mensaje que llega (20/10): las reglas de `debeSonarEnLaWeb`. */
async function sonarSiCorresponde(base: BaseLocal | null, mensaje: ChatMessage, yo: string, abierto: string | null): Promise<void> {
  const silenciado = base ? Boolean((await base.chats.get(mensaje.chatId))?.muted) : false;
  const visible = document.visibilityState === 'visible';
  if (debeSonarEnLaWeb({ senderId: mensaje.senderId, yo, chatId: mensaje.chatId, abierto, visible, silenciado, kind: mensaje.kind, soloEnElHilo: mensaje.hiloDe !== undefined && !mensaje.enElChat })) sonarMensaje();
}

/** What my other devices hid in this chat (José, 13/11), merged when it opens. */
async function pullHidden(base: BaseLocal, jwt: string, chatId: string): Promise<void> {
  const hidden = await api<{ seqs: number[] }>(`/chats/${chatId}/ocultos`, { jwt });
  if (hidden.ok) await hideManyLocally(base, chatId, hidden.data.seqs);
}

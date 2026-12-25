import { signalReturned } from './signalReturn';
import type { LiveLocation } from '@lilachat/shared';
import { markBoot } from './boot/bootTrace';
import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Reaccion } from '@lilachat/shared';
import { announceChatListsChanged } from './chat/chatLists/chatListsEvents';
import { receiveLinksChanged, receiveMessageLink } from './chat/links/linkNotesStore';
import { receiveDriveCopy } from './chat/driveSave/driveSaveStore';
import { receiveReportCopies } from './chat/reportPhotoSave/reportPhotoStore';
import { receiveBotMarks } from './chat/botMarks/botMarksStore';
import { receiveClientWhatsapp } from './spaces/clients/whatsapp/clientWhatsappStore';
import { receivePresence, receivePresenceSnapshot } from './presence/presenceStatus';
import { announceSocketTurn } from './socketTurn';

/**
 * El socket vive FUERA del componente.
 *
 * React monta, desmonta y vuelve a montar durante el arranque; si cada montaje
 * abriera y cerrara su propio socket, cada carga dejaría un handshake a medio
 * hacer —y el «closed before the connection is established» en la consola—.
 * Acá se reutiliza mientras sea la misma sesión.
 */
let socketVivo: Socket | null = null;
let duenos = 0;

type OpcionesDeSocket = Parameters<typeof io>[1];

function obtenerSocket(opciones: OpcionesDeSocket): Socket {
  duenos += 1;
  if (!socketVivo) {
    socketVivo = io(opciones);
    announceSocketTurn();
  }
  return socketVivo;
}

/**
 * Back in the app or with the network back, it connects now: the client waits up to 5 s between tries, and on
 * José's phone «Sin conexión» stayed all that time (16/12). `disconnect` drops the wait; the server's own cut
 * (a revoked session) keeps its path in `disconnect`.
 */
function reconnectNow(): void {
  if (document.visibilityState !== 'visible' || !socketVivo || socketVivo.connected || !socketVivo.active) return;
  socketVivo.disconnect().connect();
}

/** The session's socket, for a request that is not a state of the hook (the «últ. vez» of a 1:1). */
export const currentSocket = (): Socket | null => socketVivo;

/**
 * Se suelta, no se cierra: solo cuando NADIE lo usa se apaga de verdad. Y se
 * hace en el siguiente tick, porque un remonte inmediato de React volvería a
 * pedirlo — cerrarlo en el medio es justo el problema que esto resuelve.
 */
function soltarSocket(): void {
  duenos -= 1;
  setTimeout(() => {
    if (duenos <= 0 && socketVivo) {
      socketVivo.close();
      socketVivo = null;
      duenos = 0;
      announceSocketTurn();
    }
  }, 0);
}
import { APAGADO_DE_ESCRIBIENDO_MS, BOT_MARKS_EVENT, avisarTarjeta, refrescarTodas, type BotCard, type GalleryItem } from '@lilachat/shared';
import type { ChatMessage } from './chat/types';

/**
 * El socket de la web, con el MISMO contrato que la app (F2/F4): JWT en el
 * handshake, sala por usuario, `msg.new`, `presence.*` y `receipt`.
 *
 * Un solo socket para toda la sesión, en una ref: si viviera en el estado, cada
 * render abriría uno nuevo y el server vería una avalancha de conexiones del
 * mismo usuario — que además rompe el conteo de presencia.
 */
export type SocketState = {
  connected: boolean;
  online: Set<string>;
  typingByChat: Map<string, string>;
};

export function useSocket(params: {
  jwt: string | null;
  /** Quién soy. El socket se abre por SESIÓN, no por token. */
  userId: string | null;
  onMessage: (message: ChatMessage) => void;
  onReceipt: (data: { chatId: string; userId: string; readSeq: number }) => void;
  /** Borrado para todos (`msg.deleted`): la lápida aparece sin recargar. */
  onBorrado?: (data: { chatId: string; seq: number }) => void;
  /** E3: el resumen nuevo del hilo de una raíz. */
  onHilo?: (data: { chatId: string; raiz: number; hilo: NonNullable<ChatMessage['hilo']> }) => void;
  /** Reacciones (`msg.reacciones`, 20/10): la lista entera del mensaje. */
  onReacciones?: (data: { chatId: string; seq: number; reacciones: Reaccion[] }) => void;
  /** «Eliminar para mí» from another device of mine (13/11). */
  onHidden?: (data: { chatId: string; seqs: number[] }) => void;
  /** Editado (`msg.edited`). */
  onEditado?: (data: { chatId: string; seq: number; body: string; editedAt?: string; card?: BotCard; files?: GalleryItem[]; location?: LiveLocation; clientRef?: { visitId?: string } }) => void;
  /** Algo del chat cambió en otro dispositivo (nombre, foto, archivado…). */
  onCambioDeChat?: (data: { chatId: string }) => void;
  /** My company spaces changed (a request, approved, added, deactivated): read them again. */
  onSpacesChanged?: () => void;
  /** A card (poll, event, reminder) changed (22/10): the list's pending markers read again. */
  onCardChanged?: () => void;
  /** A space's people changed (22/10): its directories refresh. */
  onMembersChanged?: (data: { workspaceId: string }) => void;
  /**
   * El server no quiere este socket: lo cortó él (el teléfono cerró la sesión
   * de esta web, W5) o rechazó el token al reconectar. Se renueva la sesión:
   * con token nuevo se reconecta; con `null`, la sesión ya se cerró.
   */
  onSinAutorizacion?: () => Promise<string | null>;
}) {
  const socketRef = useRef<Socket | null>(null);
  const handlers = useRef(params);
  handlers.current = params;

  /**
   * El token, en una ref.
   *
   * El socket se abre UNA vez por sesión y lee el token al conectar. Antes el
   * efecto dependía del `jwt`, y como al arrancar se renueva la sesión, cada
   * carga abría un socket, lo tiraba y abría otro — dos handshakes por visita y
   * un «WebSocket connection failed» en la consola cada vez.
   *
   * Cambiar el token NO obliga a reconectar: la conexión ya autenticada sigue
   * siéndolo. El token nuevo se usará en el próximo handshake, si lo hay.
   */
  const jwtRef = useRef(params.jwt);
  jwtRef.current = params.jwt;

  const hayToken = Boolean(params.jwt);
  const reconectarConTokenNuevo = useRef(false);

  useEffect(() => {
    if (!reconectarConTokenNuevo.current || !params.jwt) return;
    reconectarConTokenNuevo.current = false;
    socketRef.current?.connect();
  }, [params.jwt]);

  const [state, setState] = useState<SocketState>({
    connected: false,
    online: new Set(),
    typingByChat: new Map(),
  });

  useEffect(() => {
    if (!jwtRef.current) return;

    const socket = obtenerSocket({
      // Función y no valor: socket.io la vuelve a llamar en cada reintento, así
      // que un token renovado entra solo en la reconexión.
      auth: (cb: (datos: Record<string, unknown>) => void) => cb({ token: jwtRef.current }),
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;
    /** El apagado pendiente de «escribiendo» por chat: un `on` nuevo lo reinicia. */
    const apagadoDeEscribiendo = new Map<string, ReturnType<typeof setTimeout>>();

    socket.on('connect', () => {
      markBoot('socket');
      setState((prev) => ({ ...prev, connected: true }));
      // Lo que cambió con el socket caído no se pierde: las tarjetas montadas se vuelven a pedir (W3c).
      refrescarTodas();
      signalReturned();
    });
    // Una encuesta, un evento o un recordatorio del chat cambió: su tarjeta se vuelve a pedir (W3c).
    socket.on('ref.changed', (cambio: Parameters<typeof avisarTarjeta>[0]) => {
      avisarTarjeta(cambio);
      handlers.current.onCardChanged?.();
    });
    // Un corte del SERVER no se reintenta solo (socket.io lo deja así): sin
    // esto, una web revocada se quedaba mostrando los chats con «Sin conexión».
    // Con sesión renovada se reconecta con el token NUEVO: si React ya lo
    // pintó, en el acto; si no, lo hace el efecto de abajo cuando llegue
    // (reconectar con el viejo volvía a rebotar y cerraba la sesión).
    const reautorizar = () => {
      const rechazado = jwtRef.current;
      void handlers.current.onSinAutorizacion?.().then((renovada) => {
        if (!renovada) return;
        if (jwtRef.current && jwtRef.current !== rechazado) socket.connect();
        else reconectarConTokenNuevo.current = true;
      });
    };
    socket.on('disconnect', (motivo: string) => {
      setState((prev) => ({ ...prev, connected: false }));
      if (motivo === 'io server disconnect') reautorizar();
    });
    socket.on('connect_error', (error: Error) => {
      if (error?.message === 'unauthorized') reautorizar();
    });

    socket.on('msg.new', (message: ChatMessage) => handlers.current.onMessage(message));
    socket.on('receipt', (data: { chatId: string; userId: string; readSeq: number }) =>
      handlers.current.onReceipt(data)
    );
    socket.on('msg.deleted', (data: { chatId: string; seq: number }) => handlers.current.onBorrado?.(data));
    // A bot closing its card (PATCH) comes the same way, with the new card and no «editado».
    socket.on('msg.edited', (data: { chatId: string; seq: number; body: string; editedAt?: string; card?: BotCard; files?: GalleryItem[]; location?: LiveLocation; clientRef?: { visitId?: string } }) =>
      handlers.current.onEditado?.(data)
    );
    socket.on('chat.changed', (data: { chatId: string }) => handlers.current.onCambioDeChat?.(data));
    socket.on('workspaces.changed', () => handlers.current.onSpacesChanged?.());
    socket.on('chatLists.changed', announceChatListsChanged);
    socket.on('workspace.members.changed', (data: { workspaceId: string }) => handlers.current.onMembersChanged?.(data));
    // E3: el resumen nuevo de una raíz («4 respuestas · última 10:42»).
    socket.on('msg.hilo', (data: { chatId: string; raiz: number; hilo: NonNullable<ChatMessage['hilo']> }) => handlers.current.onHilo?.(data));
    socket.on('msg.reacciones', (data: { chatId: string; seq: number; reacciones: Reaccion[] }) => handlers.current.onReacciones?.(data));
    socket.on('msg.hidden', (data: { chatId: string; seqs: number[] }) => handlers.current.onHidden?.(data));
    // José 18/11: a notes chat's link card and its categories; the store tells the local base and the open view.
    socket.on('msg.link', receiveMessageLink);
    // José 22/12: where a photo of a client's channel went in a service's Drive.
    socket.on('msg.driveCopy', receiveDriveCopy);
    // José 23/12: the draft reports a photo of a client's channel went to.
    socket.on('msg.reportCopy', receiveReportCopies);
    // José 25/12: a bot's status mark on a message («Registrado en Portal»).
    socket.on(BOT_MARKS_EVENT, receiveBotMarks);
    // José 23/12: the client's WhatsApp group changed for that channel (a send, a «No», a message).
    socket.on('client.whatsapp', receiveClientWhatsapp);
    socket.on('chat.links.changed', receiveLinksChanged);

    // El snapshot llega al conectar y trae a TODOS los que ya están en línea.
    // Sin él, los puntos verdes solo aparecerían para quien se conecte después
    // que yo (la lección de F4).
    //
    // Viene como `{online: [...]}` y NO como un array pelado. Escribir el
    // contrato de memoria costó una pantalla en blanco: `new Set(objeto)` tira
    // «object is not iterable» y se lleva puesta toda la app.
    socket.on('presence.snapshot', (data: { online?: string[] }) =>
      setState((prev) => ({ ...prev, online: new Set(data?.online ?? []) }))
    );
    // «Ausente» / «Ocupado» (pending 15) ride on the same frames, in their own store.
    socket.on('presence.snapshot', receivePresenceSnapshot);
    socket.on('presence', receivePresence);

    // UN solo evento con un booleano, no dos eventos distintos.
    socket.on('presence', (data: { userId: string; online: boolean }) =>
      setState((prev) => {
        const online = new Set(prev.online);
        if (data.online) online.add(data.userId);
        else online.delete(data.userId);
        return { ...prev, online };
      })
    );

    socket.on('typing', (data: { chatId: string; userId: string; on: boolean }) => {
      setState((prev) => {
        const typingByChat = new Map(prev.typingByChat);
        if (data.on) typingByChat.set(data.chatId, data.userId);
        else typingByChat.delete(data.chatId);
        return { ...prev, typingByChat };
      });
      const previo = apagadoDeEscribiendo.get(data.chatId);
      if (previo) clearTimeout(previo);
      apagadoDeEscribiendo.delete(data.chatId);
      if (!data.on) return;
      // «Escribiendo» se APAGA solo. El evento de fin puede perderse —una
      // pestaña que se cierra no avisa— y el cartel quedaría encendido para
      // siempre, que se lee como la app colgada. Un `on` nuevo reinicia la
      // cuenta (auditoría 19/10: el timer viejo apagaba al que seguía escribiendo).
      apagadoDeEscribiendo.set(
        data.chatId,
        setTimeout(() => {
          apagadoDeEscribiendo.delete(data.chatId);
          setState((prev) => {
            const typingByChat = new Map(prev.typingByChat);
            typingByChat.delete(data.chatId);
            return { ...prev, typingByChat };
          });
        }, APAGADO_DE_ESCRIBIENDO_MS)
      );
    });

    document.addEventListener('visibilitychange', reconnectNow);
    window.addEventListener('online', reconnectNow);

    return () => {
      document.removeEventListener('visibilitychange', reconnectNow);
      window.removeEventListener('online', reconnectNow);
      // **No se cierra acá.** Cerrar un socket que todavía está conectando hace
      // que Chrome registre «WebSocket is closed before the connection is
      // established», y con React montando y desmontando en el arranque eso
      // pasaba en cada carga. El socket vive fuera del efecto: se reutiliza si
      // el mismo usuario vuelve a montar, y solo se cierra al cambiar de sesión.
      soltarSocket();
      socketRef.current = null;
      for (const espera of apagadoDeEscribiendo.values()) clearTimeout(espera);
    };
    // Depende de QUIÉN, no del token: renovar la sesión no puede tirar el
    // socket. `hayToken` cubre el paso de deslogueado a logueado.
  }, [params.userId, hayToken]);

  return { ...state, socket: socketRef };
}

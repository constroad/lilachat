import type { LiveLocation } from '@lilachat/shared';
import type { BotCard, BotMarks, DriveCopy, GalleryItem, LinkCard, ReportCopy } from '@lilachat/shared';
import type { MencionEnMensaje, MessageRef, ResumenDeHiloEnCliente, Reaccion } from '@lilachat/shared';
import { actionSendOutcome, avisarTarjeta, isActionKind, refrescarTodas, rescueUploads, type OutboxItem, type SendOutcome } from '@lilachat/shared';
import { io, type Socket } from 'socket.io-client';
import { pausaDelSocket, queHacerConElSocket, type PausaDelSocket } from './servicioDeConexion';
import { registrarError, registrarPerf } from '../diagnostico/diagnostico';
import { gateHandshake, OPEN_HANDSHAKE_GATE, rejectsSession, type HandshakeGate } from '../auth/sessionRenewal';
import { createConnectErrorLog } from './connectErrorLog';
import { answerAgendaRequest, answerFullAgendaRequest } from '../contacts/webAgendaRelay';
import { listenPresence } from './presenceStore';
import { listenPresenceStatus } from './presenceStatus';
import { BUILD_HEADER, UPDATE_REQUIRED_STATUS, buildHeader, reportStatus } from '../api/appBuild';

/**
 * El socket de la app. Un ÚNICO socket para toda la sesión: abrir uno por
 * pantalla multiplica reconexiones y deja eventos huérfanos al navegar.
 *
 * La reconexión la maneja socket.io (backoff propio); lo nuestro es lo que pasa
 * DESPUÉS de reconectar, que es sincronizar por cursor (`sync.pull`).
 */
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://obrix.constroad.com';

export type ServerMessage = {
  _id: string;
  chatId: string;
  seq: number;
  senderId: string;
  clientKey: string;
  kind: string;
  body?: string;
  /** A wink's id (kind `guino`, José 21/10). */
  wink?: string;
  /** A shared contact (kind `contact`, pending 9): `userId` when that number is on Lilachat. */
  contact?: { name: string; phone: string; userId?: string };
  /** A shared location (kind `location`, pending 11). */
  location?: LiveLocation;
  /** A bot's card (`specs/BOTS-API.spec.md` §b): `body` carries its summary. */
  card?: BotCard;
  /** What a bot's card points to (agentes 14/11): a visit's card opens Lilachat's visit screens. */
  clientRef?: { kind?: string; visitId?: string };
  /** A bot's photos and videos, drawn as an album (José via agentes 09/11). */
  files?: GalleryItem[];
  /** A Dali prospect wrote it on WhatsApp (§c-prospectos, 16/11): their name, not the bot's that delivered it. */
  prospect?: { name: string; phone: string; sentAt?: string; adTitle?: string };
  /** An app's answer sent to the channel by who asked: «José usó /clima» on top. */
  sharedBy?: { name: string; command: string; shortcut?: boolean };
  /** José 13/11: a copy forwarded from another chat. */
  forwarded?: boolean;
  /** A notes chat's link card, sorted by category (José 18/11): Lila reads it and picks its category. */
  link?: LinkCard;
  /** Where its photo, video or document was kept in a client's service Drive (José 22/12). */
  driveCopy?: DriveCopy;
  /** The draft reports its photo went to (José 23/12, `msg.reportCopy`). */
  reportCopies?: ReportCopy[];
  /** Status marks bots put on it, by `<botId>:<key>` (José 25/12, `msg.botMarks`): «Registrado en Portal». */
  botMarks?: BotMarks;
  /** El sobre cifrado, en chats secretos (F9). Llega en vez de `body`. */
  envelope?: { v: 1; nonce: string; ciphertext: string };
  /** La encuesta o el evento que publica este mensaje (18/10): se dibuja como tarjeta. */
  ref?: MessageRef;
  /** Las @menciones del texto (18/10): se dibujan con el nombre que TÚ le tienes. */
  menciones?: MencionEnMensaje[];
  media?: {
    mediaId: string;
    /** La miniatura, para la burbuja. */
    thumbUrl?: string;
    /** El archivo COMPLETO: es lo que abre el visor y lo que se guarda. */
    url?: string;
    mime?: string;
    /** El nombre original y el tamaño: un documento ES su nombre. */
    fileName?: string;
    sizeBytes?: number;
    /** A PDF's pages (José 17/11). */
    pages?: number;
    /** La forma de una foto o un video (FL9); sin ella, el cuadrado de 220. */
    width?: number;
    height?: number;
    /** La onda de una nota de voz (FL9); sin ella, la línea de siempre. */
    onda?: number[];
    /** An animated sticker of my own (pending 37). */
    animated?: boolean;
    /** A sticker's sound (José 26/11): absolute URL; it plays only when its speaker is tapped. */
    audioUrl?: string;
    /** Burned with the camera's stamp at the bottom: the bubble crops from there (José 13/11). */
    stamped?: boolean;
    /** Sent together with other photos (pending 12): drawn as one card. */
    album?: string;
    /** Duración de una nota de voz en ms. */
    durationMs?: number;
    /** A secret chat's photo or video still being decrypted on the phone, or one that could not be (pending 67). */
    sealed?: 'opening' | 'failed';
  };
  /**
   * El aviso de un cambio del grupo (`kind: 'system'`). Trae el EVENTO y con
   * qué resolver los nombres; la frase la arma la app con la agenda del
   * teléfono. `body` es el respaldo, con los nombres que conoce el server.
   */
  system?: {
    evento: string;
    targetId?: string;
    valor?: string;
    quien?: { phone?: string; name?: string };
    aQuien?: { phone?: string; name?: string };
  };
  /**
   * Cuándo se borró, si se borró. Con esto puesto, `body`, `envelope` y `media`
   * NO vienen: el server los vacía de verdad. La app muestra la lápida.
   */
  deletedAt?: string;
  /** R31/10-B6: when it disappears; past it nothing is drawn. */
  disappearsAt?: string;
  /** A qué mensaje responde, si es una respuesta. */
  replyToSeq?: number;
  /** E3: respuesta en el hilo de este `seq`; `enElChat` = se ve también en el chat. */
  hiloDe?: number;
  enElChat?: boolean;
  /** An app's reply in a lane of its card's thread («planta», «obra»; José 23/12). */
  hiloCarril?: string;
  /** En la raíz: el resumen de su hilo (cuántas, la última, quiénes). */
  hilo?: ResumenDeHiloEnCliente;
  /** Reacciones (20/10): una por persona, en el orden en que llegaron. */
  reacciones?: Reaccion[];
  /** Se editó (José, 17/10/2026): la burbuja dice «Editado». */
  editedAt?: string;
  at: string;
};

export type SendAck =
  | { ok: true; seq: number; duplicate: boolean }
  | { ok: false; status?: number; message?: string };

let socket: Socket | null = null;

/** Quien quiere enterarse de CADA conexión, sin importar qué pantalla está abierta. */
const alConectarListeners = new Set<() => void>();

/** Se llama en cada `connect` del socket (el primero y cada reconexión). */
export function alConectar(listener: () => void): () => void {
  alConectarListeners.add(listener);
  return () => alConectarListeners.delete(listener);
}

/** Who hears that a chat changed (`chat.changed`: members, name, a block lifted), with no screen open. */
const chatChangedListeners = new Set<(chatId: string) => void>();

export function onChatChanged(listener: (chatId: string) => void): () => void {
  chatChangedListeners.add(listener);
  return () => chatChangedListeners.delete(listener);
}

/** Who renews the session when the server refuses the socket for it: socket.io does not retry that refusal. */
const sessionRejectedListeners = new Set<() => void>();

export function onSessionRejected(listener: () => void): () => void {
  sessionRejectedListeners.add(listener);
  return () => sessionRejectedListeners.delete(listener);
}

function notifySessionRejected(): void {
  for (const listener of sessionRejectedListeners) listener();
}

/** The token the next handshake carries; an expired one waits for the renewal instead (03/12). */
let currentToken = '';
let handshakeGate: HandshakeGate = OPEN_HANDSHAKE_GATE;

/** Opens the socket, unless its token is expired: then the renewal's `connectSocket` opens it. */
function openWithCurrentToken(live: Socket): void {
  const { decision, gate } = gateHandshake(handshakeGate, currentToken, Date.now());
  handshakeGate = gate;
  if (decision === 'connect') live.connect();
  else if (decision === 'renew-first') notifySessionRejected();
}

const connectErrors = createConnectErrorLog((reason) => void registrarError(reason, 'socket'));

/** The socket says its build too: `build` in its auth, read by the server's handshake check. */
function socketBuild(): { build?: string } {
  const header = buildHeader();
  return header[BUILD_HEADER] ? { build: header[BUILD_HEADER] } : {};
}

export function connectSocket(token: string): Socket {
  currentToken = token;
  const decision = queHacerConElSocket(socket);
  if (socket && decision !== 'crear') {
    // El arranque entra con el JWT guardado y el refresh trae uno nuevo: el
    // socket se queda, y su próxima conexión usa el token vigente.
    socket.auth = { token, ...socketBuild() };
    // Pausado: se reconecta el MISMO, con todos sus oyentes (FL8). Antes se
    // reemplazaba y las llamadas de la sesión quedaban escuchando el viejo.
    if (decision === 'reconectar') openWithCurrentToken(socket);
    return socket;
  }
  socket = io(BASE_URL, {
    auth: { token, ...socketBuild() },
    transports: ['websocket'],
    // Sin techo de reintentos: el teléfono puede estar horas sin señal y tiene
    // que reconectar solo cuando vuelva.
    reconnection: true,
    reconnectionDelayMax: 30_000,
    // Opened below, once the token is known to be alive.
    autoConnect: false,
  });
  // Below LilaStore's minimum the server refuses the socket (backlog 32): the update hook checks at once.
  socket.on('connect_error', (error: Error) => {
    connectErrors.failed(error.message);
    if (error.message === 'update_required') reportStatus(UPDATE_REQUIRED_STATUS);
    if (rejectsSession(error.message)) notifySessionRejected();
  });
  socket.on('connect', () => {
    connectErrors.connected();
    rescueUploads();
    for (const listener of alConectarListeners) listener();
    // Lo que cambió con el socket pausado: las tarjetas montadas se vuelven a pedir.
    refrescarTodas();
  });
  // Encuestas, eventos y recordatorios del grupo en vivo (19/10).
  socket.on('ref.changed', avisarTarjeta);
  // An unblock tells both sides with this (Aracely 24/12): the send queue tries again what the block refused.
  socket.on('chat.changed', (data: { chatId?: unknown }) => {
    if (typeof data?.chatId !== 'string') return;
    for (const listener of chatChangedListeners) listener(data.chatId);
  });
  listenPresence(socket);
  listenPresenceStatus(socket);
  // The linked web asks this phone for contact names (20/10, option «b»).
  const current = socket;
  current.on('agenda.pedido', (request: { requestId?: unknown; phones?: unknown }) => void answerAgendaRequest(current, request));
  current.on('agenda.pedidoTodo', (request: { requestId?: unknown }) => void answerFullAgendaRequest(current, request));
  openWithCurrentToken(current);
  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
  currentToken = '';
  handshakeGate = OPEN_HANDSHAKE_GATE;
}

/**
 * Pausar el socket al ir a segundo plano, SIN destruirlo.
 *
 * José, 30/08/2026: «nunca recibí la notificación de que Wilson me envió
 * mensajes». La causa: con la app en background pero el socket vivo, el server
 * lo veía «en línea» y NO mandaba push —los push van solo a quien no tiene
 * socket—. Al desconectar, el server lo marca offline y el mensaje siguiente
 * entra por FCM.
 *
 * `disconnect()` y NO `disconnectSocket()`: se conserva la MISMA instancia con
 * todos sus listeners, así que `resume` reabre sin que las pantallas montadas
 * pierdan su referencia.
 */
export function pauseSocket(): void {
  aplicarPausa('pausar');
}

export function resumeSocket(): void {
  aplicarPausa('reanudar');
  if (socket && !socket.connected) openWithCurrentToken(socket);
}

/**
 * The network came back with the app in front (José 26/11): connect now, not
 * after socket.io's backoff (up to 30 s). `disconnect` + `connect` because a
 * plain `connect` during the backoff waits for it. Never from the background:
 * a paused socket stays paused.
 */
export function reconnectNow(): void {
  if (!socket || socket.connected) return;
  socket.disconnect();
  openWithCurrentToken(socket);
}

/** En plena llamada la pausa espera (FL11): por el socket llega que el otro colgó. */
let pausa: PausaDelSocket = { enLlamada: false, pausaPendiente: false };

function aplicarPausa(evento: Parameters<typeof pausaDelSocket>[1]): void {
  const resultado = pausaDelSocket(pausa, evento);
  pausa = resultado.estado;
  if (resultado.desconectar) socket?.disconnect();
}

/** La llamada empieza o termina: mientras dure, ir al fondo no pausa el socket. */
export function sostenerPorLlamada(activa: boolean): void {
  aplicarPausa(activa ? 'llamada' : 'fin-de-llamada');
}

export function getSocket(): Socket | null {
  return socket;
}

const ACTION_EVENT = { react: 'msg.react', edit: 'msg.edit', delete: 'msg.delete' } as const;

/**
 * A queued reaction, edit or delete of a sent message (José 18/12). The server answers `{ ok, motivo }`; no ack
 * is not a refusal — the action is idempotent, so it is asked again.
 */
export async function sendActionOverSocket(item: OutboxItem): Promise<SendOutcome> {
  const live = socket;
  const target = item.target;
  if (!live?.connected || !target || !isActionKind(item.kind)) return { status: 'unreachable' };
  const frame = { chatId: item.chatId, seq: target.seq, ...(item.kind === 'react' ? { emoji: target.emoji ?? null } : {}), ...(item.kind === 'edit' ? { body: target.body ?? '', madeAt: item.queuedAt } : {}) };
  try {
    return actionSendOutcome(item, (await live.timeout(12_000).emitWithAck(ACTION_EVENT[item.kind], frame)) as { ok?: boolean; motivo?: string; status?: number });
  } catch {
    return { status: 'unreachable' };
  }
}

/**
 * Envía por el socket con ack. Traduce a las etiquetas del outbox: lo que el
 * motor puro entiende, no lo que socket.io devuelve.
 */
export async function sendOverSocket(frame: {
  chatId: string;
  clientKey: string;
  body?: string;
  envelope?: { v: 1; nonce: string; ciphertext: string };
  kind?: string;
  replyToSeq?: number;
  menciones?: MencionEnMensaje[];
  hiloDe?: number;
  enElChat?: boolean;
}): Promise<
  | { status: 'sent'; seq: number }
  | { status: 'duplicate'; seq: number }
  | { status: 'rejected'; httpStatus: number; message?: string }
  | { status: 'unauthorized' }
  | { status: 'unreachable' }
> {
  const live = socket;
  if (!live?.connected) return { status: 'unreachable' };
  try {
    const inicio = Date.now();
    const ack = (await live.timeout(12_000).emitWithAck('msg.send', frame)) as SendAck;
    // Línea base de FL0 (spec §45): cuánto tarda el server en confirmar.
    if (ack.ok && !ack.duplicate) void registrarPerf('ack-envio', Date.now() - inicio);
    if (ack.ok) return ack.duplicate ? { status: 'duplicate', seq: ack.seq } : { status: 'sent', seq: ack.seq };
    if (ack.status === 401) return { status: 'unauthorized' };
    return { status: 'rejected', httpStatus: ack.status ?? 500, message: ack.message };
  } catch {
    // Timeout del ack: NO es un rechazo — el mensaje puede haber llegado. Se
    // reintenta, y la idempotencia por clientKey evita el duplicado.
    return { status: 'unreachable' };
  }
}

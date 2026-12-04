import { visibleEnElChat } from './hilos.js';
import { acuseDelGrupo } from './acuses.js';

/**
 * La lista de chats en vivo, sin ir al server (salió de la app el 19/10 para
 * que la web haga lo mismo: pedía la lista entera con cada mensaje y cada
 * acuse). Genérica: la app y la web tienen su `ChatSummary`, con estos campos.
 */
export type UltimoDeLaFila = { seq: number; body?: string; kind?: string; senderId: string; at: string; system?: unknown; deletedAt?: string; hiloDe?: number };
export type ResumenEnVivo = {
  id: string;
  kind?: string;
  memberIds: readonly string[];
  lastSeq: number;
  unread: number;
  markedUnread?: boolean;
  /** Up to where I read (from the server). The chat opens from it: a stale one replayed winks (22/10). */
  readSeq?: number;
  othersReadSeq: number;
  othersDeliveredSeq: number;
  acuseDe?: readonly string[];
  lastMessage: UltimoDeLaFila | null;
};

/** Lo que trae un `msg.new` y le importa a la lista. */
export type MensajeEnVivo = {
  chatId: string;
  seq: number;
  senderId: string;
  kind?: string;
  body?: string;
  at: string;
  system?: unknown;
  /** E3: es una respuesta de hilo (la vista previa lo dice). */
  hiloDe?: number;
  /** A thread reply also sent to the chat: it shows there and counts as unread. */
  enElChat?: boolean;
  /** A wink's id (José, 21/10). */
  wink?: string;
  /** The file, whose type names a GIF in the list (pending 53). */
  media?: { mime?: string };
};

/** My cursor moved to `seq`, only on a row that has one (an older server sends none). */
const readUpTo = (chat: ResumenEnVivo, seq: number): { readSeq?: number } =>
  chat.readSeq === undefined ? {} : { readSeq: Math.max(chat.readSeq, seq) };

/**
 * Aplica un `msg.new` a la lista de chats, sin ir al server.
 *
 * Antes cada mensaje entrante recargaba la lista entera por HTTP (tres viajes a
 * la base más uno por chat) para cambiar una fila. Ahora se cambia esa fila.
 *
 * Devuelve `null` si el chat no está en la lista: es una conversación nueva y
 * solo el server sabe su nombre y sus miembros. Un duplicado devuelve la MISMA
 * lista, y los chats que no cambian conservan su referencia: así la fila
 * memoizada no se vuelve a dibujar.
 */
export function aplicarMensajeALista<C extends ResumenEnVivo>(
  chats: C[],
  mensaje: MensajeEnVivo,
  yo: string,
  /** El chat que se está mirando: sus mensajes se leen al llegar. */
  chatAbierto: string | null = null
): C[] | null {
  const indice = chats.findIndex((chat) => chat.id === mensaje.chatId);
  if (indice === -1) return null;
  const actual = chats[indice];
  if (!actual || mensaje.seq <= actual.lastSeq) return chats;

  // A reply only in a thread does not count: the main chat hides it and the thread has its own chip (pending 108).
  const yaLeido = String(mensaje.senderId) === yo || mensaje.chatId === chatAbierto || !visibleEnElChat(mensaje);
  const actualizado = {
    ...actual,
    lastSeq: mensaje.seq,
    unread: yaLeido ? actual.unread : actual.unread + 1,
    ...(mensaje.chatId === chatAbierto ? readUpTo(actual, mensaje.seq) : {}),
    lastMessage: {
      seq: mensaje.seq,
      // Un sobre cifrado no trae `body`: la vista previa queda sin texto.
      body: mensaje.body,
      kind: mensaje.kind,
      senderId: String(mensaje.senderId),
      at: mensaje.at,
      system: mensaje.system,
      ...(mensaje.hiloDe !== undefined ? { hiloDe: mensaje.hiloDe } : {}),
      ...(mensaje.wink ? { wink: mensaje.wink } : {}),
      ...(mensaje.media?.mime ? { mime: mensaje.media.mime } : {}),
    },
  } as C;
  return chats.map((chat, i) => (i === indice ? actualizado : chat));
}

/**
 * Al volver de un chat, su contador queda en 0. Antes la lista se remontaba y
 * lo traía del server; con la lista viva debajo (FL1) se corrige acá.
 */
export function marcarLeido<C extends ResumenEnVivo>(chats: C[], chatId: string): C[] {
  const indice = chats.findIndex((chat) => chat.id === chatId);
  const actual = chats[indice];
  // Abrir el chat también quita la marca de «no leído» (FL9; el server igual).
  const cursorBehind = actual?.readSeq !== undefined && actual.readSeq < actual.lastSeq;
  if (!actual || (actual.unread === 0 && !actual.markedUnread && !cursorBehind)) return chats;
  return chats.map((chat, i) => (i === indice ? { ...actual, unread: 0, markedUnread: false, ...readUpTo(actual, actual.lastSeq) } : chat));
}

/**
 * My reads heard live, laid over a list the server answered (23/10): a load
 * that left before my receipt came back with the old count, and the «1» stayed
 * until the next reload. Never raises a count; an untouched list keeps its reference.
 */
export function applyMyReads<C extends ResumenEnVivo>(chats: C[], reads: ReadonlyMap<string, number>): C[] {
  if (reads.size === 0) return chats;
  let changed = false;
  const next = chats.map((chat) => {
    const seq = reads.get(chat.id);
    if (seq === undefined) return chat;
    const unread = Math.min(chat.unread, Math.max(0, chat.lastSeq - seq));
    if (unread === chat.unread) return chat;
    changed = true;
    return { ...chat, unread, ...readUpTo(chat, seq) };
  });
  return changed ? next : chats;
}

/**
 * El punto verde de una fila (FL10, auditoría §46.3): solo en un 1:1, como
 * WhatsApp. En un grupo, con varios conectados, sería ruido permanente.
 */
export function puntoEnLinea(chat: Pick<ResumenEnVivo, 'kind' | 'memberIds'>, yo: string, enLinea: ReadonlySet<string>): boolean {
  return chat.kind === 'direct' && chat.memberIds.some((id) => id !== yo && enLinea.has(id));
}

/** Una carga de hace menos que esto ya está al día (ms). */
const CARGA_RECIENTE_MS = 3000;

/**
 * Al conectar el socket, ¿recargar la lista? (FL4). Solo si la última carga
 * buena no es reciente: al arrancar, la carga del montaje y la primera
 * conexión llegaban juntas y eran dos pedidos iguales.
 */
export function debeRecargarAlConectar(params: { ultimaCarga: number | null; ahora: number }): boolean {
  return params.ultimaCarga === null || params.ahora - params.ultimaCarga > CARGA_RECIENTE_MS;
}

/** Un `receipt` del socket, tal como llega. */
export type AcuseEnVivo = { chatId?: unknown; userId?: unknown; readSeq?: unknown; deliveredSeq?: unknown };
/** Lo que cada miembro acusó en vivo, por chat: el mínimo de un grupo lo necesita. */
export type CursoresEnVivo = Map<string, { leido: Map<string, number>; entregado: Map<string, number> }>;

const subir = (mapa: Map<string, number>, quien: string, seq: unknown) => {
  if (typeof seq === 'number' && seq > (mapa.get(quien) ?? 0)) mapa.set(quien, seq);
};

const calcular = (mapa: Map<string, number>, base: number, acuseDe?: readonly string[]) =>
  acuseDe ? acuseDelGrupo({ otros: acuseDe, porMiembro: mapa, base }) : Math.max(base, ...mapa.values());

/**
 * Un acuse en vivo, aplicado a la fila (José, 19/10: «2 checks en el chat, 1
 * en la lista, y al volver a entrar 1»). Antes solo el chat abierto escuchaba
 * los acuses: la lista se quedaba con los del server y el chat, al volver,
 * partía de esa base vieja. Misma regla que el chat (`useAcuses`): en un
 * grupo manda el menor, y quien no acusó en vivo vale lo que dijo el server.
 * Si el check no cambia, devuelve la MISMA lista.
 */
export function aplicarAcuseALista<C extends ResumenEnVivo>(chats: C[], acuse: AcuseEnVivo, yo: string, cursores: CursoresEnVivo): C[] {
  const { chatId, userId } = acuse;
  if (typeof chatId !== 'string' || typeof userId !== 'string') return chats;
  const indice = chats.findIndex((chat) => chat.id === chatId);
  const actual = chats[indice];
  if (!actual) return chats;
  if (userId === yo) return aplicarMiAcuse(chats, indice, actual, acuse.readSeq);
  const delChat = cursores.get(chatId) ?? { leido: new Map(), entregado: new Map() };
  cursores.set(chatId, delChat);
  subir(delChat.leido, userId, acuse.readSeq);
  subir(delChat.entregado, userId, acuse.deliveredSeq);
  const othersReadSeq = calcular(delChat.leido, actual.othersReadSeq, actual.acuseDe);
  const othersDeliveredSeq = Math.max(othersReadSeq, calcular(delChat.entregado, actual.othersDeliveredSeq, actual.acuseDe));
  if (othersReadSeq === actual.othersReadSeq && othersDeliveredSeq === actual.othersDeliveredSeq) return chats;
  return chats.map((chat, i) => (i === indice ? { ...actual, othersReadSeq, othersDeliveredSeq } : chat));
}

/**
 * MI acuse (leí en la web, o el server marcó lo mío al enviar): baja mis no
 * leídos de esa fila y quita la marca de «no leído», como hace el server.
 */
function aplicarMiAcuse<C extends ResumenEnVivo>(chats: C[], indice: number, actual: C, readSeq: unknown): C[] {
  if (typeof readSeq !== 'number') return chats;
  const unread = Math.min(actual.unread, Math.max(0, actual.lastSeq - readSeq));
  const cursorBehind = actual.readSeq !== undefined && actual.readSeq < readSeq;
  if (unread === actual.unread && !actual.markedUnread && !cursorBehind) return chats;
  return chats.map((chat, i) => (i === indice ? { ...actual, unread, markedUnread: false, ...readUpTo(actual, readSeq) } : chat));
}

/** Un `msg.edited` o `msg.deleted` del socket, tal como llega. */
export type CambioDeMensaje = { chatId?: unknown; seq?: unknown; body?: unknown };

/** La fila cuyo último mensaje es ese `seq`, o -1. */
function filaDelUltimo(chats: readonly ResumenEnVivo[], cambio: CambioDeMensaje): number {
  if (typeof cambio.chatId !== 'string' || typeof cambio.seq !== 'number') return -1;
  return chats.findIndex((chat) => chat.id === cambio.chatId && chat.lastMessage?.seq === cambio.seq);
}

/** Editaron el último mensaje: la vista previa dice lo nuevo (auditoría 19/10). */
export function aplicarEdicionALista<C extends ResumenEnVivo>(chats: C[], cambio: CambioDeMensaje): C[] {
  const indice = filaDelUltimo(chats, cambio);
  const actual = chats[indice];
  if (!actual?.lastMessage || typeof cambio.body !== 'string') return chats;
  const lastMessage = { ...actual.lastMessage, body: cambio.body };
  return chats.map((chat, i) => (i === indice ? { ...actual, lastMessage } : chat));
}

/** The fields that draw a picture beside the preview: a deleted photo kept its thumbnail in the list (José 13/11). */
const PICTURE_FIELDS = ['thumb', 'wink', 'mime'];
function withoutPicture<L extends object>(last: L): L {
  return Object.fromEntries(Object.entries(last).filter(([field]) => !PICTURE_FIELDS.includes(field))) as L;
}

/** Borraron el último para todos: la vista previa dice «Se eliminó este mensaje». */
export function aplicarBorradoALista<C extends ResumenEnVivo>(chats: C[], cambio: CambioDeMensaje, ahora: string): C[] {
  const indice = filaDelUltimo(chats, cambio);
  const actual = chats[indice];
  if (!actual?.lastMessage) return chats;
  const lastMessage = { ...withoutPicture(actual.lastMessage), body: undefined, deletedAt: ahora };
  return chats.map((chat, i) => (i === indice ? { ...actual, lastMessage } : chat));
}

/** A socket event on a chat of a space list, as both clients route it (José 03/12: deletes were missing). */
export type LiveChatEvent =
  | { type: 'message'; message: MensajeEnVivo }
  | { type: 'receipt'; chatId: string; userId?: string }
  | { type: 'deleted'; chatId: string; seq: number };

/**
 * One live event applied to a space's list, same rules as the personal list. A message moves its row,
 * MY receipt clears its count, a delete for everyone turns the preview into the tombstone (before, the
 * space list never heard `msg.deleted` and kept the text until a reload). Unchanged = same reference.
 */
export function applyLiveChatEvent<C extends ResumenEnVivo>(chats: C[], event: LiveChatEvent, context: { me: string; openChatId: string | null; now: string }): C[] {
  if (event.type === 'message') return aplicarMensajeALista(chats, event.message, context.me, context.openChatId) ?? chats;
  if (event.type === 'deleted') return aplicarBorradoALista(chats, event, context.now);
  return event.userId === context.me ? marcarLeido(chats, event.chatId) : chats;
}

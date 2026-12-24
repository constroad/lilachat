/**
 * La cola de salida de mensajes. Motor PURO, compartido por app y web.
 *
 * Se encola **el hecho** («mandé este texto a este chat»), no la pantalla que
 * lo produjo. Las reglas salieron de colas ya probadas en producción
 * (asistencia, recepciones, evidencias de despacho) y ninguna es opcional:
 *
 * 1. **`clientKey` nace en el cliente** y sobrevive a todos los reintentos. Es
 *    lo que hace que reenviar el mismo mensaje no lo duplique.
 * 2. **Un duplicado del server es ÉXITO.** Que conteste «ya lo tenía» significa
 *    que el hecho está guardado — que es exactamente lo que se quería.
 * 3. **Anti-wedge**: un ítem que el server rechaza PARA SIEMPRE (400/403/404/
 *    410) queda FALLIDO, con su motivo, y la cola lo saltea. Si se quedara al
 *    frente reintentando, bloquearía todo lo que viene atrás.
 * 4. **401 marca todo como fallido**: la credencial ya no vale, y reintentar
 *    con ella no va a funcionar.
 *
 * Desde FL8 (auditoría 17/10/2026) lo rechazado NO se borra: antes se
 * descartaba y la burbuja desaparecía sin aviso —con un 401, la cola entera—.
 * Ahora queda en pantalla como «No se envió» y la persona elige reintentar o
 * borrar (`reintentarEnLaCola`, `descartarDeLaCola`).
 * 5. **Sin respuesta NO es rechazo**: se reintenta con espera creciente.
 */

import type { MencionEnMensaje } from './menciones.js';
import type { LiveLocationMinutes } from './liveLocation.js';
import type { SharedLocation } from './sharedLocation.js';
import { aplicarReaccion, type Reaccion } from './reacciones.js';
import { refusedByBlock } from './blockedContacts.js';

/** What a queued reaction, edit or delete does to message `seq`. `emoji: null` removes the reaction; `body` is the new text. */
export type QueuedTarget = { seq: number; emoji?: string | null; body?: string };
export type ActionKind = 'react' | 'edit' | 'delete';
export const isActionKind = (kind: OutboxItem['kind']): kind is ActionKind => kind === 'react' || kind === 'edit' || kind === 'delete';
/** The kinds that leave over HTTP with their own `clientKey` (the rest of the messages go over the socket). */
export const isHttpKind = (kind: OutboxItem['kind']): boolean => kind === 'location' || kind === 'sticker' || kind === 'gif' || kind === 'forward' || kind === 'contact';

/**
 * A place waiting to leave (José 18/12: without signal it failed outright instead of queuing). Only the
 * coordinates: the name and address resolve on the server, the map draws from them. `liveMinutes` = a live
 * location, which starts following the phone once the server confirms it.
 */
export type QueuedLocation = { lat: number; lng: number; accuracy?: number; liveMinutes?: LiveLocationMinutes };

export type OutboxItem = {
  /** Idempotencia: nace acá y no cambia jamás. */
  clientKey: string;
  chatId: string;
  kind: 'text' | 'image' | 'video' | 'file' | 'location' | 'sticker' | 'gif' | 'forward' | 'contact' | 'react' | 'edit' | 'delete';
  body?: string;
  /** `kind: 'location'`: it leaves over HTTP (`POST /chats/:id/locations`), not over the socket. */
  location?: QueuedLocation;
  /** `kind: 'sticker'`: over HTTP (`POST /chats/:id/stickers`); `replyToSeq`, `hiloDe` and `enElChat` travel on the item. */
  stickerId?: string;
  /** `kind: 'forward'`: a message of another chat (`from`, `seq`) sent here by reference (`POST /chats/:id/reenviar`). */
  forward?: { from: string; seq: number };
  /** `kind: 'gif'`: over HTTP (`POST /gifs/send`), the same way. */
  gifId?: string;
  /** How a waiting sticker or GIF draws without signal (its image may already be cached). */
  preview?: { url: string; mime?: string; width?: number; height?: number };
  /** `kind: 'contact'`: over HTTP (`POST /chats/:id/contacts`). */
  contact?: { name: string; phone: string };
  /** `react` / `edit` / `delete` of an already sent message (José 18/12): over the socket, `seq` is the target. */
  target?: QueuedTarget;
  /**
   * El sobre cifrado, en los chats secretos (F9). **Excluyente con `body`**: la
   * cola vive en disco, así que guardar los dos dejaría el texto legible en el
   * teléfono aunque el server nunca lo vea.
   */
  envelope?: { v: 1; nonce: string; ciphertext: string };
  mediaId?: string;
  replyToSeq?: number;
  /** Las @menciones del texto (18/10). Nunca junto al sobre: el server no ve ese texto. */
  menciones?: MencionEnMensaje[];
  /** E3: respuesta en el hilo de este `seq`; `enElChat` = también en el chat principal. */
  hiloDe?: number;
  enElChat?: boolean;
  /** Reloj del cliente: sirve para ordenar lo pendiente en pantalla. */
  queuedAt: string;
  attempts: number;
  /** El server lo rechazó para siempre: por qué. La cola lo saltea. */
  fallo?: string;
};

export type SendOutcome =
  | { status: 'sent'; seq: number }
  /** El server ya lo tenía: mismo hecho, mismo `seq`. */
  | { status: 'duplicate'; seq: number }
  | { status: 'rejected'; httpStatus: number; message?: string }
  | { status: 'unauthorized' }
  | { status: 'unreachable' };

export type OutboxEffect =
  | { action: 'confirm'; clientKey: string; seq: number }
  | { action: 'fail'; clientKey: string; reason: string }
  | { action: 'retry'; clientKey: string; delayMs: number }
  | { action: 'fail-all'; reason: string };

/** Estados finales del server: reintentar no cambiaría nada. */
const PERMANENT_REJECTIONS = new Set([400, 403, 404, 410, 413, 422]);

/** Espera creciente, con techo: 1s, 2s, 4s… hasta 60s. */
export const RETRY_BASE_MS = 1_000;
export const RETRY_MAX_MS = 60_000;

export function retryDelayMs(attempts: number): number {
  const exponent = Math.max(0, attempts - 1);
  return Math.min(RETRY_BASE_MS * 2 ** exponent, RETRY_MAX_MS);
}

/**
 * Qué hacer con un ítem según lo que contestó el server. Es la función que
 * concentra TODAS las reglas de arriba; el resto del código solo la obedece.
 */
export function resolveOutcome(item: OutboxItem, outcome: SendOutcome): OutboxEffect {
  switch (outcome.status) {
    case 'sent':
    case 'duplicate':
      // Regla 2: el duplicado se confirma igual que un envío nuevo.
      return { action: 'confirm', clientKey: item.clientKey, seq: outcome.seq };
    case 'unauthorized':
      return { action: 'fail-all', reason: 'Tu sesión venció. Vuelve a entrar para mandarlo.' };
    case 'rejected':
      if (PERMANENT_REJECTIONS.has(outcome.httpStatus)) {
        return { action: 'fail', clientKey: item.clientKey, reason: outcome.message || 'El servidor rechazó este mensaje.' };
      }
      // 5xx y demás: el server está mal, no el mensaje.
      return { action: 'retry', clientKey: item.clientKey, delayMs: retryDelayMs(item.attempts) };
    case 'unreachable':
      return { action: 'retry', clientKey: item.clientKey, delayMs: retryDelayMs(item.attempts) };
  }
}

/** Aplica un efecto a la cola. Devuelve una cola NUEVA (no muta). */
export function applyEffect(queue: OutboxItem[], effect: OutboxEffect): OutboxItem[] {
  switch (effect.action) {
    case 'fail-all':
      return queue.map((item) => (item.fallo ? item : { ...item, fallo: effect.reason }));
    case 'fail':
      return queue.map((item) => (item.clientKey === effect.clientKey ? { ...item, fallo: effect.reason } : item));
    case 'confirm':
      return queue.filter((item) => item.clientKey !== effect.clientKey);
    case 'retry':
      return queue.map((item) =>
        item.clientKey === effect.clientKey ? { ...item, attempts: item.attempts + 1 } : item
      );
  }
}

/**
 * Encolar. Idempotente por `clientKey`: tocar «enviar» dos veces con el mismo
 * mensaje no lo encola dos veces.
 */
export function enqueue(queue: OutboxItem[], item: OutboxItem): OutboxItem[] {
  if (queue.some((queued) => queued.clientKey === item.clientKey)) return queue;
  return [...queue, item];
}

/**
 * El siguiente a mandar: FIFO estricto entre los que no fallaron — el orden del
 * chat es el del autor. Un fallido no bloquea a los de atrás (anti-wedge).
 */
export function nextPending(queue: OutboxItem[]): OutboxItem | null {
  return queue.find((item) => !item.fallo) ?? null;
}

/** «Reintentar» sobre un fallido: sin marca y con los intentos en cero, en su lugar. */
export function reintentarEnLaCola(queue: OutboxItem[], clientKey: string): OutboxItem[] {
  return queue.map((item) => {
    if (item.clientKey !== clientKey) return item;
    const { fallo: _fallo, ...limpio } = item;
    return { ...limpio, attempts: 0 };
  });
}

/**
 * What a block refused goes again, each in its place (Aracely 24/12: José unblocked her and her two messages stayed
 * «No se envió» for good, so she said she could not write to him). The queue calls it on connect and when a chat
 * changes (an unblock tells both sides); still blocked, the server refuses again and the bubble stays as it was.
 * With `chatId`, only that chat. Nothing to retry: the same queue.
 */
export function retryBlockRefused(queue: OutboxItem[], chatId?: string): OutboxItem[] {
  const waits = (item: OutboxItem) => refusedByBlock(item.fallo) && (chatId === undefined || item.chatId === chatId);
  if (!queue.some(waits)) return queue;
  return queue.map((item) => {
    if (!waits(item)) return item;
    const { fallo: _fallo, ...clean } = item;
    return { ...clean, attempts: 0 };
  });
}

/** «Borrar» un fallido: sale de la cola para siempre. */
export function descartarDeLaCola(queue: OutboxItem[], clientKey: string): OutboxItem[] {
  return queue.filter((item) => item.clientKey !== clientKey);
}

/**
 * Arma lo que se encola, cifrando ANTES si el chat es secreto.
 *
 * La cola se persiste en AsyncStorage —o sea, en DISCO—. En un chat con candado
 * el texto plano no puede quedar ahí: no serviría de nada contra quien tenga el
 * teléfono. Por eso el cifrado ocurre acá, al encolar, y no al enviar.
 *
 * Devuelve `null` cuando no hay nada que mandar o cuando el cifrado FALLA. Ese
 * segundo caso importa: caer a texto plano sería el peor error posible —el
 * usuario ve el candado y el mensaje sale desnudo—, así que se prefiere no
 * mandar y que la pantalla lo diga.
 */
export function buildOutboxItem(params: {
  chatId: string;
  clientKey: string;
  text: string;
  queuedAt: string;
  replyToSeq?: number;
  /** Solo en chats cifrados. `null` = no se pudo cifrar. */
  seal?: (text: string) => { v: 1; nonce: string; ciphertext: string } | null;
  /** Las @menciones, calculadas sobre el texto YA recortado (los rangos cuentan desde ahí). */
  menciones?: (text: string) => MencionEnMensaje[];
  /** E3: responder en un hilo (y si se ve también en el chat). */
  hiloDe?: number;
  enElChat?: boolean;
}): OutboxItem | null {
  const text = params.text.trim();
  if (!text) return null;

  const base = {
    clientKey: params.clientKey,
    chatId: params.chatId,
    kind: 'text' as const,
    queuedAt: params.queuedAt,
    attempts: 0,
    ...(params.replyToSeq !== undefined ? { replyToSeq: params.replyToSeq } : {}),
    ...(params.hiloDe !== undefined ? { hiloDe: params.hiloDe, ...(params.enElChat ? { enElChat: true } : {}) } : {}),
  };

  if (!params.seal) {
    const menciones = params.menciones?.(text) ?? [];
    return { ...base, body: text, ...(menciones.length > 0 ? { menciones } : {}) };
  }

  const envelope = params.seal(text);
  return envelope ? { ...base, envelope } : null;
}

/** A location to queue: the same `clientKey` travels on every retry, so a lost answer never sends it twice. */
export function buildLocationOutboxItem(params: {
  chatId: string;
  clientKey: string;
  location: SharedLocation;
  liveMinutes?: LiveLocationMinutes;
  queuedAt: string;
}): OutboxItem {
  const { lat, lng, accuracy } = params.location;
  return {
    clientKey: params.clientKey,
    chatId: params.chatId,
    kind: 'location',
    location: { lat, lng, ...(accuracy !== undefined ? { accuracy } : {}), ...(params.liveMinutes ? { liveMinutes: params.liveMinutes } : {}) },
    queuedAt: params.queuedAt,
    attempts: 0,
  };
}

/** What the location route answered, as the app and the web read it. */
export type LocationSendResult =
  | { ok: true; seq: number; duplicate: boolean }
  | { ok: false; status: number | 'network'; message?: string };

/**
 * The location route's answer as the queue reads it. A 409 is the server saying it already has this
 * `clientKey`: success, like a duplicate (rule 2); it carries no `seq`, so it confirms with 0 and the
 * message arrives through `msg.new`.
 */
/** The same answer for every message that leaves over HTTP (location, sticker, contact). */
export function httpSendOutcome(result: LocationSendResult): SendOutcome {
  if (result.ok) return result.duplicate ? { status: 'duplicate', seq: result.seq } : { status: 'sent', seq: result.seq };
  if (result.status === 'network') return { status: 'unreachable' };
  if (result.status === 401) return { status: 'unauthorized' };
  if (result.status === 409) return { status: 'duplicate', seq: 0 };
  return { status: 'rejected', httpStatus: result.status, message: result.message };
}

const queuedAtOf = (queuedAt: string | undefined) => queuedAt ?? new Date().toISOString();

/** A sticker to send: the server reuses its file; the `clientKey` makes a retry a duplicate. */
export function buildStickerOutboxItem(params: { chatId: string; clientKey: string; stickerId: string; preview?: OutboxItem['preview']; replyToSeq?: number; hiloDe?: number; enElChat?: boolean; queuedAt?: string }): OutboxItem {
  return {
    clientKey: params.clientKey,
    chatId: params.chatId,
    kind: 'sticker',
    stickerId: params.stickerId,
    ...(params.preview ? { preview: params.preview } : {}),
    ...(params.replyToSeq !== undefined ? { replyToSeq: params.replyToSeq } : {}),
    ...(params.hiloDe !== undefined ? { hiloDe: params.hiloDe, ...(params.enElChat ? { enElChat: true } : {}) } : {}),
    queuedAt: queuedAtOf(params.queuedAt),
    attempts: 0,
  };
}

/** A GIF to send: the server downloads it from GIPHY; the `clientKey` makes a retry a duplicate. */
export function buildGifOutboxItem(params: { chatId: string; clientKey: string; gifId: string; preview?: OutboxItem['preview']; replyToSeq?: number; hiloDe?: number; enElChat?: boolean; queuedAt?: string }): OutboxItem {
  const { stickerId: _unused, ...gif } = buildStickerOutboxItem({ ...params, stickerId: params.gifId });
  return { ...gif, kind: 'gif', gifId: params.gifId };
}

/** A message of another chat forwarded here by reference (the server copies it, files included). */
export function buildForwardOutboxItem(params: { chatId: string; clientKey: string; from: string; seq: number; queuedAt?: string }): OutboxItem {
  return { clientKey: params.clientKey, chatId: params.chatId, kind: 'forward', forward: { from: params.from, seq: params.seq }, queuedAt: queuedAtOf(params.queuedAt), attempts: 0 };
}

/** A contact card to send. */
export function buildContactOutboxItem(params: { chatId: string; clientKey: string; name: string; phone: string; queuedAt?: string }): OutboxItem {
  return { clientKey: params.clientKey, chatId: params.chatId, kind: 'contact', contact: { name: params.name, phone: params.phone }, queuedAt: queuedAtOf(params.queuedAt), attempts: 0 };
}

/** A reaction, an edit or a delete of a message that already has its `seq`. */
export function buildActionOutboxItem(params: { chatId: string; clientKey: string; kind: ActionKind; target: QueuedTarget; queuedAt?: string }): OutboxItem {
  return { clientKey: params.clientKey, chatId: params.chatId, kind: params.kind, target: params.target, queuedAt: queuedAtOf(params.queuedAt), attempts: 0 };
}

const sameTarget = (a: OutboxItem, b: OutboxItem) => isActionKind(a.kind) && a.chatId === b.chatId && a.target?.seq === b.target?.seq;

/**
 * Queue an action over a message. Only the last word counts: a new reaction replaces the queued one on that
 * message, a new edit the queued edit, and a delete drops the queued reaction and edit (and a second delete).
 * A failed item (`fallo`) is the person's to retry or discard, so it is never replaced.
 */
export function enqueueAction(queue: OutboxItem[], item: OutboxItem): OutboxItem[] {
  if (!isActionKind(item.kind)) return enqueue(queue, item);
  const replaced = (queued: OutboxItem) => !queued.fallo && sameTarget(queued, item) && (item.kind === 'delete' || queued.kind === item.kind);
  // A reaction or an edit over a message whose delete is queued would only be refused by the server.
  if (item.kind !== 'delete' && queue.some((queued) => !queued.fallo && queued.kind === 'delete' && sameTarget(queued, item))) return queue;
  return enqueue(queue.filter((queued) => !replaced(queued)), item);
}

/** What the server answered to a socket action (`{ ok, motivo }`), as the queue reads it. */
export function actionSendOutcome(item: OutboxItem, ack: { ok?: boolean; motivo?: string; status?: number } | null): SendOutcome {
  const seq = item.target?.seq ?? 0;
  if (ack?.ok) return { status: 'sent', seq };
  if (!ack) return { status: 'unreachable' };
  // Deleting what is already deleted is the fact the person wanted: a lost answer must not turn into «No se envió».
  if (item.kind === 'delete' && /ya estaba eliminado/i.test(ack.motivo ?? '')) return { status: 'duplicate', seq };
  return { status: 'rejected', httpStatus: ack.status ?? 400, message: ack.motivo };
}

type Overlaid = { chatId: string; seq: number; senderId?: unknown; body?: string; reacciones?: Reaccion[]; deletedAt?: string; editedAt?: string; media?: unknown; envelope?: unknown };

/**
 * The messages as the person already sees them: the queued reactions, edits and deletes applied over what the
 * server last said. The echo (`msg.reacciones`, `msg.edited`, `msg.deleted`) replaces it once the action leaves.
 */
export function applyQueuedActions<T extends Overlaid>(messages: readonly T[], queue: readonly OutboxItem[], me: string): T[] {
  const actions = queue.filter((item) => isActionKind(item.kind) && !item.fallo && item.target);
  if (actions.length === 0) return messages as T[];
  return messages.map((message) => {
    let result = message;
    for (const item of actions) {
      if (item.chatId !== message.chatId || item.target?.seq !== message.seq) continue;
      if (item.kind === 'delete') {
        result = { ...result, deletedAt: item.queuedAt, body: undefined, media: undefined, envelope: undefined, reacciones: undefined };
      } else if (item.kind === 'edit' && !result.deletedAt && item.target.body) {
        result = { ...result, body: item.target.body, editedAt: item.queuedAt };
      } else if (item.kind === 'react' && !result.deletedAt) {
        result = { ...result, reacciones: aplicarReaccion(result.reacciones, me, item.target.emoji ?? null, item.queuedAt) };
      }
    }
    return result;
  });
}

/** @see httpSendOutcome */
export const locationSendOutcome = httpSendOutcome;

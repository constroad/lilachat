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
  kind: 'text' | 'image' | 'video' | 'file' | 'location';
  body?: string;
  /** `kind: 'location'`: it leaves over HTTP (`POST /chats/:id/locations`), not over the socket. */
  location?: QueuedLocation;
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
export function locationSendOutcome(result: LocationSendResult): SendOutcome {
  if (result.ok) return result.duplicate ? { status: 'duplicate', seq: result.seq } : { status: 'sent', seq: result.seq };
  if (result.status === 'network') return { status: 'unreachable' };
  if (result.status === 401) return { status: 'unauthorized' };
  if (result.status === 409) return { status: 'duplicate', seq: 0 };
  return { status: 'rejected', httpStatus: result.status, message: result.message };
}

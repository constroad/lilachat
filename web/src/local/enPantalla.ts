import { SHARED_LOCATION_BODY, applyQueuedActions, isActionKind, type OutboxItem } from '@lilachat/shared';
import type { ChatMessage, MensajeEnPantalla } from '../chat/types';

/**
 * Lo confirmado más lo de la cola, como se dibuja. Lo pendiente va al final, en
 * el orden en que se escribió, y un pendiente que ya está confirmado (el eco
 * llegó antes de vaciar la cola) no sale dos veces.
 */
/** What a waiting sticker, GIF, contact or forward draws as (José 18/12): the image it will have, or its summary. */
function stubOf(item: OutboxItem): Partial<MensajeEnPantalla> {
  if (item.kind === 'location') return { body: SHARED_LOCATION_BODY };
  if (item.kind === 'contact') return { kind: 'text', body: `👤 ${item.contact?.name ?? ''}` };
  if (item.kind === 'forward') return { kind: 'text', body: '↪ Reenviado' };
  if ((item.kind === 'sticker' || item.kind === 'gif') && item.preview) {
    return { kind: item.kind === 'gif' ? 'image' : 'sticker', body: undefined, media: { url: item.preview.url, mime: item.preview.mime, width: item.preview.width, height: item.preview.height } };
  }
  return item.kind === 'gif' ? { kind: 'text', body: 'GIF' } : {};
}

export function juntarConPendientes(confirmados: ChatMessage[], cola: OutboxItem[], yo: string): MensajeEnPantalla[] {
  // A reaction, edit or delete waiting for the signal shows on its message, not as a bubble (José 18/12).
  const mostrados = applyQueuedActions(confirmados, cola, yo);
  const yaEstan = new Set(confirmados.map((uno) => uno.clientKey));
  const pendientes = cola
    .filter((item) => !isActionKind(item.kind) && !yaEstan.has(item.clientKey))
    .sort((a, b) => a.queuedAt.localeCompare(b.queuedAt))
    .map(
      (item): MensajeEnPantalla => ({
        chatId: item.chatId,
        seq: Number.MAX_SAFE_INTEGER,
        senderId: yo,
        clientKey: item.clientKey,
        kind: item.kind,
        body: item.body,
        // José 18/12: a queued place draws as its card, with the clock, until it leaves.
        ...(item.location ? { location: { lat: item.location.lat, lng: item.location.lng, accuracy: item.location.accuracy } } : {}),
        menciones: item.menciones,
        replyToSeq: item.replyToSeq,
        ...(item.hiloDe !== undefined ? { hiloDe: item.hiloDe } : {}),
        ...(item.enElChat ? { enElChat: true } : {}),
        at: item.queuedAt,
        estado: item.fallo ? 'fallido' : 'enviando',
        motivoDelFallo: item.fallo,
        ...stubOf(item),
      })
    );
  return [...mostrados, ...pendientes];
}

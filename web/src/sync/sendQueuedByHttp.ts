import { httpSendOutcome, type OutboxItem, type SendOutcome } from '@lilachat/shared';
import { api } from '../api';
import type { ChatMessage } from '../chat/types';

const TIMEOUT_MS = 15_000;

/** The route and body of each message that leaves over HTTP with its own `clientKey`. */
function requestOf(item: OutboxItem): { path: string; body: Record<string, unknown> } | null {
  const target = { ...(item.replyToSeq !== undefined ? { replyToSeq: item.replyToSeq } : {}), ...(item.hiloDe !== undefined ? { hiloDe: item.hiloDe, enElChat: item.enElChat === true } : {}) };
  if (item.kind === 'location' && item.location) return { path: `/chats/${item.chatId}/locations`, body: { ...item.location, clientKey: item.clientKey } };
  if (item.kind === 'sticker' && item.stickerId) return { path: `/chats/${item.chatId}/stickers`, body: { stickerId: item.stickerId, clientKey: item.clientKey, ...target } };
  if (item.kind === 'gif' && item.gifId) return { path: '/gifs/send', body: { chatId: item.chatId, gifId: item.gifId, clientKey: item.clientKey, ...target } };
  if (item.kind === 'forward' && item.forward) return { path: `/chats/${item.chatId}/reenviar`, body: { desde: item.forward.from, seq: item.forward.seq, clientKey: item.clientKey } };
  return null;
}

/**
 * How the web's queue sends a location, sticker, GIF or forward (José 18/12: without signal they failed outright
 * instead of queuing). A retry after a lost answer is a duplicate, not a second card; the answer that carries no
 * `seq` (a forward) confirms with 0 and the message comes through `msg.new`.
 */
export async function sendQueuedByHttp(jwt: string, item: OutboxItem): Promise<SendOutcome> {
  const request = requestOf(item);
  if (!request) return { status: 'rejected', httpStatus: 400, message: 'No se pudo enviar.' };
  if (!jwt) return { status: 'unreachable' };
  const sent = await api<{ message?: ChatMessage; duplicate?: boolean }>(request.path, { jwt, body: request.body, timeoutMs: TIMEOUT_MS });
  if (sent.ok) return httpSendOutcome({ ok: true, seq: sent.data?.message?.seq ?? 0, duplicate: sent.data?.duplicate === true });
  // `api` says 0 when the request never reached the server (offline, timeout).
  return httpSendOutcome({ ok: false, status: sent.status > 0 ? sent.status : 'network', message: sent.message });
}

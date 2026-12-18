import { locationSendOutcome, type OutboxItem, type SendOutcome } from '@lilachat/shared';
import { api } from '../api';
import type { ChatMessage } from '../chat/types';

/**
 * How the web's queue sends a queued location (José 18/12: without signal it failed outright instead of
 * queuing). Over HTTP with its own `clientKey`: a retry after a lost answer is a duplicate, not a second card.
 */
export async function sendLocationByHttp(jwt: string, item: OutboxItem): Promise<SendOutcome> {
  if (!item.location) return { status: 'rejected', httpStatus: 400, message: 'Falta la ubicación.' };
  if (!jwt) return { status: 'unreachable' };
  const sent = await api<{ message: ChatMessage; duplicate: boolean }>(`/chats/${item.chatId}/locations`, { jwt, body: { ...item.location, clientKey: item.clientKey }, timeoutMs: 15_000 });
  if (sent.ok) return locationSendOutcome({ ok: true, seq: sent.data.message.seq, duplicate: sent.data.duplicate });
  // `api` says 0 when the request never reached the server (offline, timeout).
  return locationSendOutcome({ ok: false, status: sent.status > 0 ? sent.status : 'network', message: sent.message });
}

import { httpSendOutcome, type OutboxItem, type SendOutcome } from '@lilachat/shared';
import { reenviarMensajeA, sendQueuedGif, sendQueuedSticker, shareContact } from '../api/client';
import { loadCredential } from '../auth/credentialStore';
import { sendQueuedLocation } from './location/sendQueuedLocation';

type Answer = { ok: true; data: { message?: unknown; duplicate: boolean } } | { ok: false; status: number | 'network'; message?: string };

/** The reply and thread a queued sticker or GIF carries (`enElChat` only travels with a thread). */
const targetOf = ({ replyToSeq, hiloDe, enElChat }: OutboxItem) => ({
  ...(replyToSeq !== undefined ? { replyToSeq } : {}),
  ...(hiloDe !== undefined ? { hiloDe, enElChat: enElChat === true } : {}),
});

/** The route answered: a message with its `seq`, or none (a contact and a forward: the card comes through `msg.new`). */
const outcomeOf = (sent: Answer): SendOutcome => httpSendOutcome(sent.ok ? { ok: true, seq: (sent.data.message as { seq?: number } | undefined)?.seq ?? 0, duplicate: sent.data.duplicate } : sent);

function send(jwt: string, item: OutboxItem): Promise<Answer> | null {
  if (item.kind === 'sticker' && item.stickerId) return sendQueuedSticker(jwt, item.chatId, { stickerId: item.stickerId, clientKey: item.clientKey, ...targetOf(item) });
  if (item.kind === 'gif' && item.gifId) return sendQueuedGif(jwt, item.chatId, { gifId: item.gifId, clientKey: item.clientKey, ...targetOf(item) });
  if (item.kind === 'forward' && item.forward) return reenviarMensajeA(jwt, item.chatId, { desde: item.forward.from, seq: item.forward.seq, clientKey: item.clientKey });
  if (item.kind === 'contact' && item.contact) return shareContact(jwt, item.chatId, { ...item.contact, clientKey: item.clientKey });
  return null;
}

/**
 * The messages that leave over HTTP, in their place in the send queue (José 18/12: a location, a sticker or a
 * contact shared without signal used to fail outright). Each carries its own `clientKey`: a retry after a lost
 * answer is a duplicate, never a second card.
 */
export async function sendQueuedHttp(item: OutboxItem): Promise<SendOutcome> {
  if (item.kind === 'location') return sendQueuedLocation(item);
  const credential = await loadCredential();
  if (!credential) return { status: 'unauthorized' };
  const pending = send(credential.jwt, item);
  return pending ? outcomeOf(await pending) : { status: 'rejected', httpStatus: 400, message: 'No se pudo enviar.' };
}

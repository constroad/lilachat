import { locationSendOutcome, type OutboxItem, type SendOutcome } from '@lilachat/shared';
import { shareLocation } from '../../api/client';
import { loadCredential } from '../../auth/credentialStore';
import { reportarError } from '../../ui/reportarError';
import { startLiveSharing } from './liveLocationTask';

/**
 * How the outbox sends a queued location (José 18/12: without signal it failed outright). It goes over HTTP
 * with its own `clientKey`, so a retry after a lost answer is a duplicate, never a second card. A live one
 * starts following the phone once the server has it, wherever the queue drains (open chat or background).
 */
export async function sendQueuedLocation(item: OutboxItem): Promise<SendOutcome> {
  if (!item.location) return { status: 'rejected', httpStatus: 400, message: 'Falta la ubicación.' };
  const credential = await loadCredential();
  if (!credential) return { status: 'unauthorized' };
  const sent = await shareLocation(credential.jwt, item.chatId, { ...item.location, clientKey: item.clientKey });
  if (!sent.ok) return locationSendOutcome(sent);
  const { seq, location } = sent.data.message;
  const liveUntil = location?.liveUntil;
  if (liveUntil && new Date(liveUntil).getTime() > Date.now()) {
    void startLiveSharing({ chatId: item.chatId, seq, liveUntil })
      .then((started) => { if (!started) reportarError('sendQueuedLocation.live', new Error('live sharing did not start')); })
      .catch((error: unknown) => reportarError('sendQueuedLocation.live', error));
  }
  return locationSendOutcome({ ok: true, seq, duplicate: sent.data.duplicate });
}

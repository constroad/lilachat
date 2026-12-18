import { useCallback, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { buildLocationOutboxItem, type LiveLocationMinutes, type SharedLocation } from '@lilachat/shared';
import { queueMessage } from './outboxStore';
import { useShareContact } from './contactCard/useShareContact';
import { ShareLocationSheet } from './location/ShareLocationSheet';

/**
 * What the clip shares that is not a file (pending 9 and 11): a contact from
 * the phone book and the current location. Not in a secret chat, where these
 * messages would travel unsealed.
 */
export function useClipSharing(params: { jwt: string; chatId: string; encrypted: boolean; onError: (message: string) => void }) {
  const { jwt, chatId, encrypted, onError } = params;
  const shareContactFromClip = useShareContact({ jwt, chatId, onError });
  const [locating, setLocating] = useState(false);
  // José 18/12: it goes into the outbox like a text, so without signal it waits with its clock and leaves on
  // reconnect; the queue starts a live one once the server has it (`sendQueuedLocation`).
  const send = useCallback(async (location: SharedLocation, liveMinutes?: LiveLocationMinutes) => {
    await queueMessage(buildLocationOutboxItem({ chatId, clientKey: Crypto.randomUUID(), location, liveMinutes, queuedAt: new Date().toISOString() }));
    return true;
  }, [chatId]);
  return {
    onShareContact: encrypted ? undefined : () => void shareContactFromClip(),
    onShareLocation: encrypted ? undefined : () => setLocating(true),
    sheet: <ShareLocationSheet visible={locating} onClose={() => setLocating(false)} onSend={send} />,
  };
}

import { useCallback } from 'react';
import * as Contacts from 'expo-contacts/legacy';
import * as Crypto from 'expo-crypto';
import { buildContactOutboxItem } from '@lilachat/shared';
import { queueMessage } from '../outboxStore';
import { pickContactNumber } from './pickNumber';

/**
 * «Contacto» in the clip (pending 9, José 20/10): the phone's own contact
 * picker (it needs no permission of ours), then the card goes to the chat.
 * The message arrives through the socket like any other.
 */
export function useShareContact(params: { chatId: string; onError: (message: string) => void }) {
  const { chatId, onError } = params;
  return useCallback(async () => {
    const picked = await Contacts.presentContactPickerAsync().catch(() => null);
    if (!picked) return;
    const phone = pickContactNumber(picked.phoneNumbers);
    if (!phone) return onError('Ese contacto no tiene un teléfono.');
    // Through the send queue like a text (José 18/12): without signal it waits with its clock.
    await queueMessage(buildContactOutboxItem({ chatId, clientKey: Crypto.randomUUID(), name: picked.name ?? phone, phone }));
  }, [chatId, onError]);
}

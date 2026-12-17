import type { Types } from 'mongoose';
import type { Chat } from './chatModels.js';
import { chatPinning } from './mensajesFijados.js';
import { avisarCambioDeChat } from './reparto.js';

/** Who hears that the pins moved. Apart from `mensajesFijados.ts`: the chat list reads that one, and the delivery reads the chat list. */

/** Every member reads the chat again: the pins travel with the chat list. */
export function tellPinsMoved(chat: Pick<Chat, '_id' | 'members'>): void {
  for (const member of chat.members) avisarCambioDeChat(String(member.userId), String(chat._id));
}

/** A pinned message changed its text: the bar shows the one that came with the chat list, so the list is read again. */
export async function refreshPinnedText(chatId: Types.ObjectId, seq: number): Promise<void> {
  const chat = await chatPinning(chatId, seq);
  if (chat) tellPinsMoved(chat);
}

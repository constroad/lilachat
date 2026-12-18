import type { ChatMessage, ChatSummary, MensajeEnPantalla } from '../chat/types';

/**
 * The list on screen (José 17/12: the PWA showed the chats 40 s late; the APK did not). The local base is the
 * truth, but on a phone whose base writes slowly the list the server already gave waits behind that write. Until
 * the base has chats, the server's list shows. PURE.
 */
export function shownChats(local: ChatSummary[] | null, fromServer: ChatSummary[] | null): ChatSummary[] | null {
  if (local?.length) return local;
  return fromServer ?? local;
}

/**
 * The messages on screen (José 17/12: a chat opened on the PWA said «no hay mensajes» while its base was stuck).
 * Until the local base has a confirmed message of the chat, the page the server gave shows, with what is still
 * being sent. `null` stays «loading»: an empty list is said only when the server said it too. PURE.
 */
export function shownMessages(local: MensajeEnPantalla[] | null, fromServer: ChatMessage[] | null): MensajeEnPantalla[] | null {
  if (local?.some((message) => !message.estado)) return local;
  if (fromServer === null) return local;
  const pending = local?.filter((message) => message.estado) ?? [];
  return [...fromServer, ...pending];
}

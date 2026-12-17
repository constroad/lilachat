import type { ChatSummary } from '../chat/types';

/**
 * The list on screen (José 17/12: the PWA showed the chats 40 s late; the APK did not). The local base is the
 * truth, but on a phone whose base writes slowly the list the server already gave waits behind that write. Until
 * the base has chats, the server's list shows. PURE.
 */
export function shownChats(local: ChatSummary[] | null, fromServer: ChatSummary[] | null): ChatSummary[] | null {
  if (local?.length) return local;
  return fromServer ?? local;
}

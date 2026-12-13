import type { Cursors } from '@lilachat/shared';

/** At most this many chats in one prefetch: the server answers up to 200 messages for each. */
export const MAX_PREFETCH_CHATS = 20;
/** The members of this many unread chats are fetched before they are opened. */
export const MAX_DETAIL_WARMUPS = 5;

type ListedChat = { id: string; lastSeq: number; unread: number; encrypted?: boolean };

/** The unread first (the ones most likely opened next), else the list's order. */
const unreadFirst = (chats: readonly ListedChat[]): ListedChat[] => [...chats].sort((one, other) => other.unread - one.unread);

/**
 * The chats whose newest messages are not in this browser yet, with the seq it
 * already has (the `sync.pull` cursors). A chat with nothing saved is left out:
 * cursor 0 would bring its 200 OLDEST, and opening it asks for the newest page.
 */
export function chatsToPrefetch(params: { chats: readonly ListedChat[]; localLastSeqs: Readonly<Record<string, number>>; requested: Readonly<Record<string, number>>; max?: number }): Cursors {
  const cursors: Cursors = {};
  let count = 0;
  for (const chat of unreadFirst(params.chats)) {
    if (count >= (params.max ?? MAX_PREFETCH_CHATS)) break;
    const local = params.localLastSeqs[chat.id] ?? 0;
    const alreadyAsked = (params.requested[chat.id] ?? 0) >= chat.lastSeq;
    if (chat.encrypted || chat.id in cursors || local === 0 || chat.lastSeq <= local || alreadyAsked) continue;
    cursors[chat.id] = local;
    count += 1;
  }
  return cursors;
}

/** The unread chats whose members (names, photos, app labels) are not cached yet. */
export function chatsToWarmDetail(params: { chats: readonly ListedChat[]; isCached: (chatId: string) => boolean; max?: number }): string[] {
  return unreadFirst(params.chats)
    .filter((chat) => chat.unread > 0 && !chat.encrypted && !params.isCached(chat.id))
    .slice(0, params.max ?? MAX_DETAIL_WARMUPS)
    .map((chat) => chat.id);
}

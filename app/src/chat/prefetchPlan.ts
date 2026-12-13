import type { ChatSummary } from '../api/client';

/** Which listed chats to complete before they are opened (`prefetchUnread`). Pure. */

/** At most this many chats per pull: the list is loading at the same time. */
export const MAX_PREFETCH_CHATS = 12;
type Listed = Pick<ChatSummary, 'id' | 'lastSeq' | 'unread'>;

/** The chats worth completing: with unread, in list order, not the one on screen. Pure. */
export function prefetchCandidates(chats: readonly Listed[], openChatId: string | null, max = MAX_PREFETCH_CHATS): string[] {
  return chats.filter((chat) => chat.unread > 0 && chat.id !== openChatId).slice(0, max).map((chat) => chat.id);
}

/**
 * `sync.pull` cursors: from the last stored seq, only when the server has more.
 * A chat never stored here is skipped: from 0 the server sends its OLDEST page.
 */
export function prefetchCursors(chats: readonly Listed[], stored: ReadonlyMap<string, number | null>): Record<string, number> {
  const cursors: Record<string, number> = {};
  for (const chat of chats) {
    const have = stored.get(chat.id);
    if (have === null || have === undefined || (chat.lastSeq ?? 0) <= have) continue;
    cursors[chat.id] = have;
  }
  return cursors;
}

/** What makes a new pull worth it: a candidate's last seq. Pure. */
export function prefetchKey(chats: readonly Listed[], openChatId: string | null): string {
  const ids = new Set(prefetchCandidates(chats, openChatId));
  return chats.filter((chat) => ids.has(chat.id)).map((chat) => `${chat.id}:${chat.lastSeq}`).join(',');
}

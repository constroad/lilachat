import { compareOrdinal } from './compareText.js';

/**
 * The order of a space's «Chats» tab (José 22/12, seen in Dali on the APK): what has something unread goes
 * first, then the latest activity. A list only by date hid the unread ones under the read ones. PURE.
 */
export type OrderedChat = { unread?: number; markedUnread?: boolean | undefined; lastAt?: string | undefined; lastMessage?: { at?: string } | null | undefined };

export const hasUnread = (chat: OrderedChat): boolean => (chat.unread ?? 0) > 0 || chat.markedUnread === true;

const lastActivity = (chat: OrderedChat): string => chat.lastAt ?? chat.lastMessage?.at ?? '';

/** Unread before read; within each, the newest first. */
export const unreadOnTop = (a: OrderedChat, b: OrderedChat): number => Number(hasUnread(b)) - Number(hasUnread(a));

export const unreadThenRecent = (a: OrderedChat, b: OrderedChat): number => unreadOnTop(a, b) || compareOrdinal(lastActivity(b), lastActivity(a));

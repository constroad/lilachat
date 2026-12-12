import type { MediaLibraryItem } from '@lilachat/shared';

/**
 * «Compartido en el chat» from the server (José 12/12): the tab showed only what the open
 * conversation had loaded, and the rest appeared after scrolling it. PURE: no React Native.
 */
export type SharedMessage = { seq: number; chatId: string; senderId: string; at: string; kind: string; media?: MediaLibraryItem['media'] };

/** How close to the bottom of the detail the next page is asked: a screen ahead, so it is there when reached. */
export const NEAR_END_PX = 600;

/** An item of the tab as a message, the shape the photo viewer and the PDF reader take. */
export function sharedItemAsMessage(item: MediaLibraryItem): SharedMessage {
  return { seq: item.seq, chatId: item.chatId, senderId: item.senderId, at: item.at, kind: item.kind, ...(item.media ? { media: item.media } : {}) };
}

/** The next page after the shown ones; one that came twice is drawn once. */
export function appendSharedPage(previous: readonly MediaLibraryItem[], page: readonly MediaLibraryItem[]): MediaLibraryItem[] {
  const shown = new Set(previous.map((one) => one.seq));
  return [...previous, ...page.filter((one) => !shown.has(one.seq))];
}

/** The chat's messages plus what only the tab has, by `seq`; a message both have keeps the chat copy. */
export function withSharedMessages<T extends { seq: number }, S extends { seq: number }>(loaded: readonly T[], shared: readonly S[]): readonly (T | S)[] {
  if (shared.length === 0) return loaded;
  const inChat = new Set(loaded.map((one) => one.seq));
  return [...loaded, ...shared.filter((one) => !inChat.has(one.seq))].sort((a, b) => a.seq - b.seq);
}

export function sharedLinks(items: readonly MediaLibraryItem[]): { seq: number; url: string }[] {
  return items.flatMap((one) => (one.link ? [{ seq: one.seq, url: one.link }] : []));
}

export function isNearEnd(scroll: { offsetY: number; viewHeight: number; contentHeight: number }): boolean {
  return scroll.offsetY + scroll.viewHeight >= scroll.contentHeight - NEAR_END_PX;
}

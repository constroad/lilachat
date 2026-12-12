import type { ViewableFile } from './fileViewer.js';
import type { MediaLibraryItem } from './mediaLibrary.js';

/**
 * «Compartido en el chat» from the server (José 12/12): the tab showed only what the open
 * conversation had loaded, and the rest appeared after scrolling it. PURE: shared by the APK and the web.
 */
export type SharedMessage = { seq: number; chatId: string; senderId: string; at: string; kind: string; media?: MediaLibraryItem['media'] };

/** How close to the bottom of the detail the next page is asked: a screen ahead, so it is there when reached. */
export const NEAR_END_PX = 600;

/** An item of the tab as a message, the shape the photo viewer and the PDF reader take. */
export function sharedItemAsMessage(item: MediaLibraryItem): SharedMessage {
  return { seq: item.seq, chatId: item.chatId, senderId: item.senderId, at: item.at, kind: item.kind, ...(item.media ? { media: item.media } : {}) };
}

/** A tile's identity: the message, and the file when it is one of an app's album. */
export const sharedItemKey = (item: Pick<MediaLibraryItem, 'seq' | 'fileIndex'>): string => `${item.seq}:${item.fileIndex ?? 0}`;

/** The next page after the shown ones; one that came twice is drawn once. */
export function appendSharedPage(previous: readonly MediaLibraryItem[], page: readonly MediaLibraryItem[]): MediaLibraryItem[] {
  const shown = new Set(previous.map(sharedItemKey));
  return [...previous, ...page.filter((one) => !shown.has(sharedItemKey(one)))];
}

/** A person's photo opens in the chat viewer (forward, delete); an app album's file opens in the file viewer, among the tab's album files. */
export const isAlbumItem = (item: Pick<MediaLibraryItem, 'fileIndex'>): boolean => item.fileIndex !== undefined;

export function albumFilesOf(items: readonly MediaLibraryItem[]): ViewableFile[] {
  return items.filter(isAlbumItem).flatMap((one) => (one.media?.url ? [{ url: one.media.url, name: one.media.fileName ?? (one.kind === 'video' ? 'Video' : 'Foto'), ...(one.media.mime ? { mime: one.media.mime } : {}), ...(one.media.thumbUrl ? { thumbUrl: one.media.thumbUrl } : {}) }] : []));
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

import { useSyncExternalStore } from 'react';
import { stickerLinkSourceOf } from '@lilachat/shared';

/**
 * «Hacer sticker» on a link (José 06/12): asked from the composer's link strip
 * or the video player, answered by the open conversation, which knows the chat
 * and opens the dialog. One at a time.
 */
let asked: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));
const tell = () => listeners.forEach((listener) => listener());

/** Nothing happens for a link the server would not fetch. */
export function askStickerLink(url: string): void {
  if (!stickerLinkSourceOf(url)) return;
  asked = url;
  tell();
}

export function clearStickerLinkAsk(): void {
  asked = null;
  tell();
}

export const useStickerLinkAsk = (): string | null => useSyncExternalStore(subscribe, () => asked);

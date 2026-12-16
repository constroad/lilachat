import { useSyncExternalStore } from 'react';

/**
 * Who asked to open the gallery of chat backgrounds: Ajustes or the chat's ⋮ (José 15/12). One gallery for the
 * whole session (`ChatBackgroundHost`), so the chat screen does not carry it.
 */
let open = false;
const listeners = new Set<() => void>();
const announce = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function openChatBackgroundGallery(): void {
  open = true;
  announce();
}

export function closeChatBackgroundGallery(): void {
  open = false;
  announce();
}

export const useChatBackgroundGalleryOpen = (): boolean => useSyncExternalStore(subscribe, () => open);

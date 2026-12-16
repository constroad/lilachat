import { useEffect, useSyncExternalStore } from 'react';
import { isChatBackgroundId, resolveChatBackground } from '@lilachat/shared';
import { api } from '../../api';

/**
 * «Fondo del chat» on the web (José 15/12): the person's choice lives on the server, the same as in the APK; this
 * browser remembers the last one so a chat paints with it before the server answers.
 */
const STORAGE_KEY = 'lilachat.chatBackground';
const PATH = '/me/chat-background';
/** Coming back to the tab asks again, but not on every chat opened: once a minute is plenty for a preference. */
const SYNC_MIN_GAP_MS = 60_000;

function remembered(): string {
  try {
    return resolveChatBackground(localStorage.getItem(STORAGE_KEY)).id;
  } catch {
    return resolveChatBackground(null).id;
  }
}

let current = remembered();
let choiceCount = 0;
let lastSyncAt = Number.NEGATIVE_INFINITY;
const listeners = new Set<() => void>();

function apply(id: string): void {
  current = id;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Private mode: the choice still lives on the server and in this page.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const readChatBackground = (): string => current;

export const useChatBackground = (): string => useSyncExternalStore(subscribe, readChatBackground);

/** Brings the server's choice; an answer older than a choice made meanwhile is dropped. */
export async function syncChatBackground(jwt: string): Promise<void> {
  if (!jwt || Date.now() - lastSyncAt < SYNC_MIN_GAP_MS) return;
  lastSyncAt = Date.now();
  const asked = choiceCount;
  const response = await api<{ id: string }>(PATH, { jwt });
  if (!response.ok || asked !== choiceCount) return;
  const id = resolveChatBackground(response.data.id).id;
  if (id !== current) apply(id);
}

/** Applies at once and saves it; refused, it goes back, unless a newer choice already replaced it. */
export async function chooseChatBackground(jwt: string, id: string): Promise<boolean> {
  if (!isChatBackgroundId(id)) return false;
  const previous = current;
  choiceCount += 1;
  apply(id);
  const response = await api<{ id: string }>(PATH, { jwt, method: 'PUT', body: { id } });
  if (response.ok) return true;
  if (current === id) apply(previous);
  return false;
}

/** Keeps the choice in step with the APK: on mount and when the tab comes back into view. */
export function useChatBackgroundSync(jwt: string | undefined): void {
  useEffect(() => {
    if (!jwt) return undefined;
    void syncChatBackground(jwt);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncChatBackground(jwt);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [jwt]);
}

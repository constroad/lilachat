import type { OutboxItem } from '@lilachat/shared';
import { markSafe, markUnsaved } from './unsavedWork';

/**
 * The messages not sent yet, kept in `localStorage` while the local base cannot
 * keep them: it has not answered yet, or the one in use lives in memory
 * (`usableBase`). Without it, closing the app lost them. One key per message,
 * so two tabs never overwrite each other. Sending one twice is harmless: the
 * server knows its `clientKey`.
 * **Never throws**: with the storage full or blocked, the message still goes to the queue, and the person is told (`UnsavedBand`).
 */
const prefixOf = (baseName: string) => `lilachat.unsent.${baseName}.`;

export function keepUnsent(baseName: string, item: OutboxItem): void {
  try {
    localStorage.setItem(prefixOf(baseName) + item.clientKey, JSON.stringify(item));
    markSafe(item.clientKey);
  } catch (error) {
    markUnsaved(item.clientKey, 'message', 'refused');
    console.warn('[outbox] the unsent message has no copy:', error instanceof Error ? error.message : error);
  }
}

export function dropUnsent(baseName: string, clientKey: string): void {
  markSafe(clientKey);
  try {
    localStorage.removeItem(prefixOf(baseName) + clientKey);
  } catch {
    // Blocked storage: there was no copy either.
  }
}

export function readUnsent(baseName: string): OutboxItem[] {
  try {
    return keysOf(baseName).flatMap((key) => parse(localStorage.getItem(key)));
  } catch {
    return [];
  }
}

/** On sign-out: they belonged to who left. */
export function forgetUnsent(baseName: string): void {
  try {
    keysOf(baseName).forEach((key) => localStorage.removeItem(key));
  } catch {
    // Nothing written that could be removed.
  }
}

const keysOf = (baseName: string) => Object.keys(localStorage).filter((key) => key.startsWith(prefixOf(baseName)));

function parse(raw: string | null): OutboxItem[] {
  try {
    const item = JSON.parse(raw ?? 'null') as OutboxItem | null;
    return item?.clientKey && item.chatId ? [item] : [];
  } catch {
    return [];
  }
}

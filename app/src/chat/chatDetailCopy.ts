import { encryptedBaseInHand } from './mensajesGuardados';

/**
 * The chat's member detail (`/detail`) kept on the phone, in the same
 * encrypted base as the messages (José 14/12): the first open of each group
 * after a cold start waited for the network to name the authors. Read in the
 * opening render; the server answer refreshes it in the background.
 *
 * Nothing here throws: a copy that cannot be read or written costs one
 * request, never the chat.
 */

/** The stored detail of `detailKey` (`chatId@space`), or `null` (none, base not open yet, unreadable). */
export function readDetailCopySync<T>(detailKey: string): T | null {
  const base = encryptedBaseInHand();
  if (!base) return null;
  try {
    const row = base.getFirstSync<{ json: string }>('SELECT json FROM chat_detail WHERE detailKey = ?', detailKey);
    return row ? (JSON.parse(row.json) as T) : null;
  } catch (error) {
    console.warn('[detail-copy] not read:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Keeps the server's answer for the next cold start. Fire and forget. */
export function saveDetailCopy(detailKey: string, detail: unknown): void {
  const base = encryptedBaseInHand();
  if (!base) return;
  base
    .runAsync('INSERT OR REPLACE INTO chat_detail (detailKey, json, savedAt) VALUES (?, ?, ?)', detailKey, JSON.stringify(detail), Date.now())
    .catch((error: unknown) => console.warn('[detail-copy] not saved:', error instanceof Error ? error.message : error));
}

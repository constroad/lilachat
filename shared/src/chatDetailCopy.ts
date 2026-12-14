/**
 * When a chat's member detail (`/detail`) is asked again (José 14/12: every
 * open asked it, and the first open after a cold start waited for it). The
 * copy kept on the device is shown at once; the server is asked only when
 * this session has no answer of its own, when it is old, or when the server
 * said the chat changed (`chat.changed` bumps `version`). Pure.
 */

/** A detail answered in this session is trusted this long: members rarely change, and `chat.changed` covers when they do. */
export const CHAT_DETAIL_FRESH_MS = 5 * 60_000;

export type ChatDetailFetch = { fetchedAt: number; fetchedVersion: number | string };

export function chatDetailNeedsFetch(last: ChatDetailFetch | undefined, now: { now: number; version: number | string }): boolean {
  if (!last) return true;
  if (String(last.fetchedVersion) !== String(now.version)) return true;
  const age = now.now - last.fetchedAt;
  return age < 0 || age >= CHAT_DETAIL_FRESH_MS;
}

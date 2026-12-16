/**
 * The phone's native message notices (`AvisoDeMensaje.kt`), as the app and the
 * server see them (José 15/12: the launcher said 25 unread and it was not true).
 *
 * The native notice of a chat has a fixed id, `0x2B00 xor chatId.hashCode()`,
 * and all of them hang under one summary, `0x2AFF`. JavaScript can list what is
 * on the phone's screen (expo-notifications sees them as «foreign» notices with
 * only their id), so these ids are how the app asks the server which of those
 * chats were already read, here, on the web or on another phone. PURE.
 */

/** `AvisoDeMensaje.SUMMARY_ID`: the bundle's summary, «N mensajes de M chats». */
export const NATIVE_SUMMARY_NOTICE_ID = 0x2aff;
const CHAT_NOTICE_SALT = 0x2b00;

/** Java's `String.hashCode()`: `s[0]*31^(n-1) + … + s[n-1]`, in 32-bit two's complement, over UTF-16 units. */
export function javaStringHash(text: string): number {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) hash = (Math.imul(hash, 31) + text.charCodeAt(index)) | 0;
  return hash;
}

/** `AvisoDeMensaje.idDe(chatId)`: the id of that chat's native notice. */
export function nativeNoticeIdOf(chatId: string): number {
  return (CHAT_NOTICE_SALT ^ javaStringHash(chatId)) | 0;
}

/** How many notice ids one request may carry: a phone never shows more than a few dozen. */
export const MAX_NOTICE_IDS = 60;

/** The ids worth asking about: whole 32-bit numbers, without the summary, no repeats, capped. */
export function noticeIdsToAsk(ids: readonly unknown[]): number[] {
  const valid = ids.filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id === (id | 0) && id !== NATIVE_SUMMARY_NOTICE_ID);
  return [...new Set(valid)].slice(0, MAX_NOTICE_IDS);
}

/**
 * The id of a notice expo-notifications did not post itself
 * (`expo-notifications://foreign_notifications?id=N`, with a `tag` when it has one);
 * null for expo's own notices and anything else.
 */
export function foreignNoticeId(identifier: string): number | null {
  const match = /^expo-notifications:\/\/foreign_notifications\?(.*)$/.exec(identifier);
  if (!match) return null;
  const params = new URLSearchParams(match[1]);
  if (params.has('tag')) return null;
  const id = Number(params.get('id'));
  return Number.isInteger(id) ? id : null;
}

/**
 * The Chats large title (One UI, José 15/12): «Chats» and «N sin leer» sit
 * under the brand row and fold away once the list scrolls; the bar then reads
 * «Chats». PURE.
 *
 * Two thresholds on purpose: folding the title makes the list taller, and with
 * one threshold a list that barely scrolls would flip between both states.
 */
/** Scroll (dp) past which the title folds: about its own height. */
export const COMPACT_AFTER_DP = 48;
/** Back at the top (or pulled down to refresh): the title opens again. */
export const EXPAND_AT_DP = 4;

export function nextCompactHeader(compact: boolean, offsetY: number): boolean {
  if (!Number.isFinite(offsetY)) return compact;
  if (compact) return offsetY > EXPAND_AT_DP;
  return offsetY > COMPACT_AFTER_DP;
}

/** «0 sin leer» says nothing: with everything read the line says so. */
export const unreadLine = (unread: number): string => (unread > 0 ? `${unread} sin leer` : 'Todo leído');

/** How often a list reports its scroll for the header (ms): two frames is enough to fold a title. */
export const SCROLL_EVENT_THROTTLE_MS = 32;

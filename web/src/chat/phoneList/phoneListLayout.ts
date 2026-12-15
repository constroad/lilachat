/**
 * The phone list's head (One UI redesign, José 15/12, prototype `chatsHead`):
 * the brand row and the big «Chats» scroll with the list; once the title is
 * gone, a compact bar with «Chats» fades in (prototype `.mini`).
 */

/** The brand row (56) plus the gap and most of the title: past this, the title is under the compact bar. */
export const COMPACT_HEADER_AFTER_PX = 60;

export const compactHeaderShown = (scrollTop: number): boolean => Number.isFinite(scrollTop) && scrollTop > COMPACT_HEADER_AFTER_PX;

/** The muted line under «Chats»: how many chats have something unread (`unreadChatCount`). */
export const unreadLine = (count: number): string => `${Math.max(0, Math.trunc(count))} sin leer`;

/** A section's rows on a phone: one rounded card on the list's background (prototype `.card`). */
export const PHONE_LIST_CARD = 'mx-3 overflow-hidden rounded-[26px] bg-surface';

/**
 * The phone list's head (One UI redesign, José 15/12, prototype `chatsHead`):
 * the brand row and the big «Chats» scroll with the list; once the title is
 * gone, a compact bar with «Chats» fades in (prototype `.mini`).
 */

/** The brand row (56) plus the gap and most of the title: past this, the title is under the compact bar. */
export const COMPACT_HEADER_AFTER_PX = 60;

export const compactHeaderShown = (scrollTop: number): boolean => Number.isFinite(scrollTop) && scrollTop > COMPACT_HEADER_AFTER_PX;

/** Where the compact bar starts to fade in: the title's top reaching the bar. */
export const COMPACT_FADE_FROM_PX = 24;

/**
 * The compact bar's opacity at this scroll, frame by frame (José 15/12: the
 * motion must feel natural): it follows the finger from 0 to 1 while the
 * title slides under it, instead of popping in past one threshold.
 */
export function compactBarOpacity(scrollTop: number): number {
  if (!Number.isFinite(scrollTop)) return 0;
  return Math.min(1, Math.max(0, (scrollTop - COMPACT_FADE_FROM_PX) / (COMPACT_HEADER_AFTER_PX - COMPACT_FADE_FROM_PX)));
}

/** The muted line under «Chats»: how many chats have something unread (`unreadChatCount`); «Todo leído» at zero, like the APK. */
export const unreadLine = (count: number): string => {
  const unread = Math.max(0, Math.trunc(count));
  return unread > 0 ? `${unread} sin leer` : 'Todo leído';
};

/** A section's rows on a phone: one rounded card on the list's background (prototype `.card`). */
// In dark the list's background IS the surface: the card lifts one step so it still reads as a card.
export const PHONE_LIST_CARD = 'mx-3 overflow-hidden rounded-[26px] bg-surface dark:bg-surface-variant';

/** A section's label on a phone (prototype `.lbl`: 13 px, bold, muted, sentence case); the desktop keeps its caps. */
export const PHONE_SECTION_LABEL = 'text-[13px] font-bold text-on-surface-variant';
export const DESKTOP_SECTION_LABEL = 'text-[11px] font-bold uppercase tracking-[0.18em] text-on-surface-variant';

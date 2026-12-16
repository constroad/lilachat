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

/** The fine line between two rows, from where the text starts (prototype `.card>.row+.row`, 72 from the edge). */
const ROW_LINES = "[&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:left-[72px] [&>*+*]:before:right-0 [&>*+*]:before:top-0 [&>*+*]:before:h-px [&>*+*]:before:bg-outline/15 [&>*+*]:before:content-['']";
/** Rows that go together: one rounded card on the list's background (prototype `.card`); the dialogs use it through `ui/ListCard`. */
export const LIST_CARD = `overflow-hidden rounded-[26px] bg-surface ${ROW_LINES}`;
export const PHONE_LIST_CARD = `mx-3 ${LIST_CARD}`;

/** A section's label on a phone (prototype `.lbl`: 13 px, bold, muted, sentence case); the desktop keeps its caps. */
export const PHONE_SECTION_LABEL = 'text-[13px] font-bold text-on-surface-variant';
export const DESKTOP_SECTION_LABEL = 'text-[11px] font-bold uppercase tracking-[0.18em] text-on-surface-variant';

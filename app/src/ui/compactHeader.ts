/**
 * The Chats large title (One UI, José 15/12): «Chats» and «N sin leer» sit at
 * the top of the list and fold into the bar as the list scrolls. PURE, and
 * every function here is a worklet: it runs on the UI thread, frame by frame.
 *
 * Why continuous (José 15/12, video 20:48): the first version flipped a JS
 * boolean past 48 dp and UNMOUNTED the title, which sat ABOVE the list. The
 * list grew by the title's height (≈90 dp) in one frame and jumped under the
 * finger. Now the title lives INSIDE the scrolled content, so it moves exactly
 * with the finger, and the bar only fades «Chats» in as the title goes under
 * it: nothing changes height and nothing mounts or unmounts.
 */

/** The large title's height before it is measured (32 dp line + unread line + padding). */
export const LARGE_TITLE_FALLBACK_DP = 90;

/** How far the title has gone under the bar: 0 at the top, 1 once it is fully scrolled away. */
export function collapseProgress(offsetY: number, titleHeight: number): number {
  'worklet';
  if (!Number.isFinite(offsetY)) return 0;
  const height = titleHeight > 0 ? titleHeight : LARGE_TITLE_FALLBACK_DP;
  return Math.min(1, Math.max(0, offsetY / height));
}

/** 0 → 1 as `progress` crosses [from, to]; flat outside. */
function ramp(progress: number, from: number, to: number): number {
  'worklet';
  return Math.min(1, Math.max(0, (progress - from) / (to - from)));
}

/** The large title fades and shrinks a little while it scrolls under the bar (One UI). */
export const LARGE_TITLE_MIN_SCALE = 0.9;
export function largeTitleLook(progress: number): { opacity: number; scale: number } {
  'worklet';
  return { opacity: 1 - ramp(progress, 0, 0.7), scale: 1 - (1 - LARGE_TITLE_MIN_SCALE) * progress };
}

/** The space switcher leaves the bar first… */
export function switcherOpacity(progress: number): number {
  'worklet';
  return 1 - ramp(progress, 0.35, 0.75);
}

/** …and «Chats» arrives in its place, never both at full strength. */
export function barTitleOpacity(progress: number): number {
  'worklet';
  return ramp(progress, 0.6, 1);
}

/** Past this the switcher is mostly gone: it stops taking taps (only `pointerEvents`, no layout). */
export const SWITCHER_TAPPABLE_BELOW = 0.6;

/** The bar's compact title moves up into place by this much as it appears. */
export const BAR_TITLE_RISE_DP = 8;

/** «0 sin leer» says nothing: with everything read the line says so. */
export const unreadLine = (unread: number): string => (unread > 0 ? `${unread} sin leer` : 'Todo leído');

/** How often a list reports its scroll on the UI thread (ms): every frame. */
export const SCROLL_EVENT_THROTTLE_MS = 16;

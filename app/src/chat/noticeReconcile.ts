import { foreignNoticeId, NATIVE_SUMMARY_NOTICE_ID, noticeIdsToAsk } from '@lilachat/shared';

/**
 * The phone's native message notices against what is really unread (José
 * 15/12: the launcher said 25 unread and it was not true; a notice of a
 * 1:21 p. m. message showed up at 2:24). PURE.
 */
type Presented = { request: { identifier: string } };

/** The ids of the native notices on screen (the app draws them in Kotlin, so expo sees them as foreign). */
export function nativeNoticeIds(shown: readonly Presented[]): number[] {
  return noticeIdsToAsk(shown.map((notice) => foreignNoticeId(notice.request.identifier)));
}

/** Whether the bundle's summary («N mensajes de M chats») is on screen. */
export function summaryShown(shown: readonly Presented[]): boolean {
  return shown.some((notice) => foreignNoticeId(notice.request.identifier) === NATIVE_SUMMARY_NOTICE_ID);
}

/**
 * How long Android takes to really remove a cancelled notice. `NotificationManager.cancel`
 * only queues the removal, so the summary rebuilt right after it still listed the cancelled
 * chat and stayed alone on screen with the time of the cancel (the «2:24» notice). Rebuilt
 * after this, it lists what is really left, or goes.
 */
export const NOTICE_SETTLE_MS = 1500;

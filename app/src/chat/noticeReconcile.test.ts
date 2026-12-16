import { describe, expect, it } from 'vitest';
import { NATIVE_SUMMARY_NOTICE_ID, nativeNoticeIdOf } from '@lilachat/shared';
import { nativeNoticeIds, summaryShown } from './noticeReconcile';

const foreign = (id: number) => ({ request: { identifier: `expo-notifications://foreign_notifications?id=${id}` } });
const own = (identifier: string) => ({ request: { identifier } });
const chatA = '6adccc2c5a210fa4025f6b5d';

describe('nativeNoticeIds', () => {
  it('takes the chats\' native notices and leaves out the summary and expo\'s own notices', () => {
    // Arrange: what getPresentedNotificationsAsync returned with Aracely's chat notice, the summary and a local notice.
    const shown = [foreign(nativeNoticeIdOf(chatA)), foreign(NATIVE_SUMMARY_NOTICE_ID), own('chat-123')];
    // Act
    const ids = nativeNoticeIds(shown);
    // Assert
    expect(ids).toEqual([nativeNoticeIdOf(chatA)]);
  });
});

describe('summaryShown', () => {
  it('sees the bundle\'s summary, alone or with its chats', () => {
    expect(summaryShown([foreign(NATIVE_SUMMARY_NOTICE_ID)])).toBe(true);
    expect(summaryShown([foreign(nativeNoticeIdOf(chatA)), own('x')])).toBe(false);
  });
});

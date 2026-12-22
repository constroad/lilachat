import { describe, expect, it } from 'vitest';
import { hasUnread, unreadThenRecent } from './chatOrder.js';

/** José 22/12 (Dali, APK): the unread chats of a space's «Chats» tab go first, so nobody scrolls to find them. */
describe('unreadThenRecent', () => {
  const chat = (id: string, unread: number, at?: string, markedUnread?: boolean) => ({ id, unread, lastMessage: at ? { at } : null, ...(markedUnread ? { markedUnread } : {}) });

  it('puts the chats with something unread first, each group by its latest activity', () => {
    const chats = [chat('old-read', 0, '2026-12-01T10:00:00Z'), chat('new-read', 0, '2026-12-22T10:00:00Z'), chat('old-unread', 2, '2026-12-05T10:00:00Z'), chat('new-unread', 1, '2026-12-21T10:00:00Z')];
    expect([...chats].sort(unreadThenRecent).map((one) => one.id)).toEqual(['new-unread', 'old-unread', 'new-read', 'old-read']);
  });

  it('a chat marked unread counts as unread, and one with no message goes last', () => {
    const chats = [chat('empty', 0), chat('read', 0, '2026-12-22T10:00:00Z'), chat('marked', 0, '2026-12-01T10:00:00Z', true)];
    expect([...chats].sort(unreadThenRecent).map((one) => one.id)).toEqual(['marked', 'read', 'empty']);
    expect(hasUnread(chat('marked', 0, undefined, true))).toBe(true);
  });

  it('reads `lastAt` when the row carries it instead of the last message', () => {
    const chats = [{ id: 'a', unread: 0, lastAt: '2026-12-01T10:00:00Z' }, { id: 'b', unread: 0, lastAt: '2026-12-20T10:00:00Z' }];
    expect([...chats].sort(unreadThenRecent).map((one) => one.id)).toEqual(['b', 'a']);
  });
});

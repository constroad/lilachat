import { describe, expect, it } from 'vitest';
import { chatsToPrefetch, chatsToWarmDetail } from './prefetchBehind';

const chat = (id: string, lastSeq: number, unread = 0, encrypted = false) => ({ id, lastSeq, unread, encrypted });

describe('chatsToPrefetch', () => {
  it('asks only for the chats behind, from the seq this browser already has', () => {
    // Arrange
    const chats = [chat('a', 10), chat('b', 7), chat('c', 30)];
    // Act
    const cursors = chatsToPrefetch({ chats, localLastSeqs: { a: 8, b: 7, c: 30 }, requested: {} });
    // Assert
    expect(cursors).toEqual({ a: 8 });
  });

  it('skips a chat with nothing saved: cursor 0 would bring its 200 oldest, not the newest', () => {
    expect(chatsToPrefetch({ chats: [chat('a', 50, 3)], localLastSeqs: {}, requested: {} })).toEqual({});
  });

  it('skips secret chats (the web does not open them)', () => {
    expect(chatsToPrefetch({ chats: [chat('s', 9, 1, true)], localLastSeqs: { s: 2 }, requested: {} })).toEqual({});
  });

  it('does not ask twice for the same last seq; a newer one asks again', () => {
    const local = { a: 4 };
    expect(chatsToPrefetch({ chats: [chat('a', 9)], localLastSeqs: local, requested: { a: 9 } })).toEqual({});
    expect(chatsToPrefetch({ chats: [chat('a', 11)], localLastSeqs: local, requested: { a: 9 } })).toEqual({ a: 4 });
  });

  it('puts the unread first and stops at the limit', () => {
    const chats = [chat('a', 9), chat('b', 9, 5), chat('c', 9, 1)];
    const local = { a: 1, b: 1, c: 1 };
    expect(Object.keys(chatsToPrefetch({ chats, localLastSeqs: local, requested: {}, max: 2 }))).toEqual(['b', 'c']);
  });

  it('a chat repeated (personal list and a space) is asked once', () => {
    expect(chatsToPrefetch({ chats: [chat('a', 9), chat('a', 9)], localLastSeqs: { a: 2 }, requested: {} })).toEqual({ a: 2 });
  });
});

describe('chatsToWarmDetail', () => {
  it('warms the members of the unread chats not cached yet, up to the limit', () => {
    // Arrange
    const chats = [chat('a', 9, 2), chat('b', 9, 0), chat('c', 9, 1), chat('d', 9, 4), chat('s', 9, 3, true)];
    // Act
    const ids = chatsToWarmDetail({ chats, isCached: (id) => id === 'c', max: 1 });
    // Assert
    expect(ids).toEqual(['d']);
  });

  it('nothing to warm when no chat has unread', () => {
    expect(chatsToWarmDetail({ chats: [chat('a', 9)], isCached: () => false })).toEqual([]);
  });
});

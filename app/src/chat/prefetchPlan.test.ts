import { describe, expect, it } from 'vitest';
import { prefetchCandidates, prefetchCursors, prefetchKey } from './prefetchPlan';

const chat = (id: string, lastSeq: number, unread: number) => ({ id, lastSeq, unread });

describe('prefetchCandidates', () => {
  it('keeps only chats with unread, in list order, skipping the open one', () => {
    // Arrange
    const chats = [chat('a', 10, 0), chat('b', 20, 3), chat('c', 5, 1), chat('d', 7, 2)];
    // Act
    const ids = prefetchCandidates(chats, 'c', 5);
    // Assert
    expect(ids).toEqual(['b', 'd']);
  });

  it('stops at the cap', () => {
    const chats = Array.from({ length: 30 }, (_, index) => chat(`c${index}`, 10, 1));
    expect(prefetchCandidates(chats, null, 12)).toHaveLength(12);
  });

  it('returns nothing for an empty or read list', () => {
    expect(prefetchCandidates([], null, 12)).toEqual([]);
    expect(prefetchCandidates([chat('a', 3, 0)], null, 12)).toEqual([]);
  });
});

describe('prefetchCursors', () => {
  it('asks from what the phone has, only when the server has more', () => {
    // Arrange: b is behind, d is up to date.
    const chats = [chat('b', 20, 3), chat('d', 7, 2)];
    const stored = new Map<string, number | null>([['b', 17], ['d', 7]]);
    // Act
    const cursors = prefetchCursors(chats, stored);
    // Assert
    expect(cursors).toEqual({ b: 17 });
  });

  it('skips a chat never opened on this phone: its cursor would bring the oldest messages', () => {
    const cursors = prefetchCursors([chat('n', 50, 4)], new Map([['n', null]]));
    expect(cursors).toEqual({});
  });

  it('skips a chat whose stored seq is unknown', () => {
    expect(prefetchCursors([chat('x', 9, 1)], new Map())).toEqual({});
  });
});

describe('prefetchKey', () => {
  it('changes when a candidate gets a new message and not otherwise', () => {
    const before = prefetchKey([chat('a', 10, 0), chat('b', 20, 3)], null);
    const read = prefetchKey([chat('a', 11, 0), chat('b', 20, 3)], null);
    const newer = prefetchKey([chat('a', 10, 0), chat('b', 21, 4)], null);
    expect(read).toBe(before);
    expect(newer).not.toBe(before);
  });
});

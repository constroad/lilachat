import { describe, expect, it } from 'vitest';
import { CHAT_DETAIL_FRESH_MS, chatDetailNeedsFetch } from './chatDetailCopy.js';

describe('chatDetailNeedsFetch', () => {
  const fetched = { fetchedAt: 1_000, fetchedVersion: 0 };

  it('asks when this session never asked', () => {
    expect(chatDetailNeedsFetch(undefined, { now: 1_000, version: 0 })).toBe(true);
  });

  it('does not ask again while the copy of this session is fresh', () => {
    // Arrange: asked 10 s ago, nothing changed in the chat.
    const now = fetched.fetchedAt + 10_000;
    // Act + Assert
    expect(chatDetailNeedsFetch(fetched, { now, version: 0 })).toBe(false);
  });

  it('asks again once the copy is old', () => {
    expect(chatDetailNeedsFetch(fetched, { now: fetched.fetchedAt + CHAT_DETAIL_FRESH_MS, version: 0 })).toBe(true);
  });

  it('asks again at once when the server said the chat changed', () => {
    expect(chatDetailNeedsFetch(fetched, { now: fetched.fetchedAt + 1, version: 1 })).toBe(true);
    expect(chatDetailNeedsFetch(fetched, { now: fetched.fetchedAt + 1, version: '1' })).toBe(true);
  });

  it('a clock that went back counts as old', () => {
    expect(chatDetailNeedsFetch(fetched, { now: fetched.fetchedAt - 5, version: 0 })).toBe(true);
  });
});

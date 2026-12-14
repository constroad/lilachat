import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { afterChatOpening, beginChatOpening, SIDE_REQUESTS_DELAY_MS } from './chatOpening';

const settled = async (promise: Promise<void>) => {
  let done = false;
  void promise.then(() => (done = true));
  await Promise.resolve();
  await Promise.resolve();
  return done;
};

describe('chat opening gate', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('lets side requests through at once when no chat is opening', async () => {
    expect(await settled(afterChatOpening())).toBe(true);
  });

  it('holds side requests while a chat opens, then lets them through', async () => {
    // Arrange
    const end = beginChatOpening();
    // Act + Assert
    expect(await settled(afterChatOpening())).toBe(false);
    vi.advanceTimersByTime(SIDE_REQUESTS_DELAY_MS);
    expect(await settled(afterChatOpening())).toBe(true);
    end();
  });

  it('closing the chat early releases what was waiting', async () => {
    const end = beginChatOpening();
    const waiting = afterChatOpening();
    end();
    expect(await settled(waiting)).toBe(true);
  });

  it('a second opening replaces the first one without stranding its waiters', async () => {
    const endFirst = beginChatOpening();
    const firstWaiter = afterChatOpening();
    const endSecond = beginChatOpening();
    expect(await settled(firstWaiter)).toBe(false);
    endFirst();
    expect(await settled(afterChatOpening())).toBe(false);
    vi.advanceTimersByTime(SIDE_REQUESTS_DELAY_MS);
    expect(await settled(firstWaiter)).toBe(true);
    endSecond();
  });
});

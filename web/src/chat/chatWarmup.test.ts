import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOVER_WARM_DELAY_MS, cancelHoverWarm, newestPageOnce, registerChatWarmer, warmChat, warmChatOnHover } from './chatWarmup';

const chat = { id: 'c1', lastSeq: 9 };

afterEach(() => {
  vi.useRealTimers();
  cancelHoverWarm();
});

describe('chatWarmup', () => {
  it('a press warms at once through the registered warmer', () => {
    // Arrange
    const warmer = vi.fn();
    const unregister = registerChatWarmer(warmer);
    // Act
    warmChat(chat);
    unregister();
    warmChat(chat);
    // Assert
    expect(warmer).toHaveBeenCalledTimes(1);
  });

  it('sweeping the list warms only the row the pointer rests on', () => {
    vi.useFakeTimers();
    const warmer = vi.fn();
    const unregister = registerChatWarmer(warmer);
    warmChatOnHover({ id: 'a', lastSeq: 1 });
    vi.advanceTimersByTime(HOVER_WARM_DELAY_MS / 2);
    warmChatOnHover({ id: 'b', lastSeq: 1 });
    vi.advanceTimersByTime(HOVER_WARM_DELAY_MS);
    unregister();
    expect(warmer.mock.calls.map(([warmed]) => warmed.id)).toEqual(['b']);
  });

  it('without a warmer (no session yet) nothing breaks', () => {
    expect(() => warmChat(chat)).not.toThrow();
  });
});

describe('newestPageOnce', () => {
  it('shares the request in flight and asks again once it settled', async () => {
    // Arrange
    const start = vi.fn(() => Promise.resolve('page'));
    // Act
    const [first, second] = await Promise.all([newestPageOnce('c1', start), newestPageOnce('c1', start)]);
    await newestPageOnce('c1', start);
    // Assert
    expect([first, second]).toEqual(['page', 'page']);
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('a failed request is not kept: the next asks again', async () => {
    const start = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('page');
    await expect(newestPageOnce('c2', start)).rejects.toThrow('offline');
    await expect(newestPageOnce('c2', start)).resolves.toBe('page');
  });
});

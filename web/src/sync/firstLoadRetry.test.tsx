import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstLoadRetryDelay, useRetryUntilLoaded, useRetryWhileFailed } from './firstLoadRetry';

/** José 17/12: the chats appeared only after leaving the app and coming back. */
describe('the first load of the list asks again by itself', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('spaces out: 2, 4, 8 and then every 15 s', () => {
    expect([0, 1, 2, 3, 9].map(firstLoadRetryDelay)).toEqual([2_000, 4_000, 8_000, 15_000, 15_000]);
  });

  it('a failed load is asked again until one is good, and then never', async () => {
    let calls = 0;
    const load = vi.fn(async () => ++calls >= 3);
    renderHook(() => useRetryUntilLoaded(load, true));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('without a session or a base it does not ask', async () => {
    const load = vi.fn(async () => false);
    renderHook(() => useRetryUntilLoaded(load, false));
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(load).not.toHaveBeenCalled();
  });

  it('a space whose chats failed asks again while it stays failed, and stops when they come', async () => {
    const retry = vi.fn();
    const { rerender } = renderHook(({ failed }) => useRetryWhileFailed(failed, retry), { initialProps: { failed: true } });
    await act(async () => { await vi.advanceTimersByTimeAsync(6_500); });
    expect(retry).toHaveBeenCalledTimes(2);
    rerender({ failed: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(retry).toHaveBeenCalledTimes(2);
  });
});

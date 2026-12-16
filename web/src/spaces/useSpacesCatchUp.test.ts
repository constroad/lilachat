import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATCH_UP_GAP_MS, useSpacesCatchUp } from './useSpacesCatchUp';

describe('useSpacesCatchUp', () => {
  beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
  afterEach(() => void vi.useRealTimers());
  const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));

  it('asks on coming back to the page and on reconnecting, never on the first connection', () => {
    const reload = vi.fn();
    const { rerender } = renderHook((connected: boolean) => useSpacesCatchUp(connected, reload), { initialProps: false });
    rerender(true);
    expect(reload).not.toHaveBeenCalled();
    comeBack();
    expect(reload).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(CATCH_UP_GAP_MS);
    rerender(false);
    rerender(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('coming back and reconnecting together ask once', () => {
    const reload = vi.fn();
    const { rerender } = renderHook((connected: boolean) => useSpacesCatchUp(connected, reload), { initialProps: true });
    rerender(false);
    comeBack();
    rerender(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

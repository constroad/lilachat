import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOTION_MS } from '@lilachat/shared';
import { useLiveRise } from './useLiveRise';

const rows = (...keys: string[]) => keys.map((key) => ({ key, own: key.startsWith('me') }));
const context = { opening: false, atEnd: () => true };

describe('useLiveRise (CHAT-MOTION e)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('nothing rises on opening; a live message does, once', () => {
    const { result, rerender } = renderHook(({ list }) => useLiveRise(list, context), { initialProps: { list: rows('a', 'b') } });
    expect(result.current('a')).toBeUndefined();
    rerender({ list: rows('a', 'b', 'me1') });
    expect(result.current('me1')?.animation).toContain('motion-rise');
    expect(result.current('b')).toBeUndefined();
    act(() => void vi.advanceTimersByTime(MOTION_MS.messageIn));
    expect(result.current('me1')).toBeUndefined();
  });

  it('a page of older ones does not', () => {
    const { result, rerender } = renderHook(({ list }) => useLiveRise(list, context), { initialProps: { list: rows('c', 'd') } });
    rerender({ list: rows('a', 'b', 'c', 'd') });
    expect(result.current('a')).toBeUndefined();
  });
});

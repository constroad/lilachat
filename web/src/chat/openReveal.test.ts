import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdsReveal, layoutSettled, loadedLastSeqOf, REVEAL_CAP_MS, SETTLE_CAP_MS, SETTLE_FRAMES, useOpenPageSettled, useRevealHold, waitsForNewest } from './openReveal';

describe('loadedLastSeqOf', () => {
  it('takes the highest confirmed seq and ignores what is still sending', () => {
    // Arrange
    const messages = [{ seq: 3 }, { seq: 9 }, { seq: 12, estado: 'enviando' as const }];
    // Act
    const loaded = loadedLastSeqOf(messages);
    // Assert
    expect(loaded).toBe(9);
  });

  it('is 0 while the local base is still being read or holds nothing', () => {
    expect(loadedLastSeqOf(null)).toBe(0);
    expect(loadedLastSeqOf([])).toBe(0);
  });
});

describe('waitsForNewest', () => {
  it('waits when the list says there is more than what is loaded and the open page has not answered', () => {
    expect(waitsForNewest({ chatLastSeq: 20, loadedLastSeq: 15, pageSettled: false })).toBe(true);
  });

  it('does not wait when everything is already here', () => {
    expect(waitsForNewest({ chatLastSeq: 20, loadedLastSeq: 20, pageSettled: false })).toBe(false);
    expect(waitsForNewest({ chatLastSeq: 0, loadedLastSeq: 0, pageSettled: false })).toBe(false);
  });

  it('stops waiting once the open page answered, even if the newest never arrives (hidden for me, swept)', () => {
    expect(waitsForNewest({ chatLastSeq: 20, loadedLastSeq: 15, pageSettled: true })).toBe(false);
  });
});

describe('holdsReveal', () => {
  const waiting = { shown: false, capReached: false, waitingMessages: true, waitingDetail: false };

  it('holds while the newest messages or the members are on their way', () => {
    expect(holdsReveal(waiting)).toBe(true);
    expect(holdsReveal({ ...waiting, waitingMessages: false, waitingDetail: true })).toBe(true);
  });

  it('shows at once when nothing is missing', () => {
    expect(holdsReveal({ ...waiting, waitingMessages: false })).toBe(false);
  });

  it('never waits on the network beyond the cap', () => {
    expect(holdsReveal({ ...waiting, waitingDetail: true, capReached: true })).toBe(false);
    expect(REVEAL_CAP_MS).toBeLessThanOrEqual(1200);
  });

  it('once shown it never hides again (a message arriving later does not blank the chat)', () => {
    expect(holdsReveal({ ...waiting, shown: true })).toBe(false);
  });
});

describe('useRevealHold', () => {
  afterEach(() => vi.useRealTimers());

  it('holds while missing, shows when it arrives, and does not hide again', () => {
    // Arrange
    const { result, rerender } = renderHook(({ messages }) => useRevealHold('c1', { messages, detail: false }), { initialProps: { messages: true } });
    expect(result.current).toBe(true);
    // Act
    rerender({ messages: false });
    rerender({ messages: true });
    // Assert
    expect(result.current).toBe(false);
  });

  it('shows at the cap even if the network never answers, and a new chat holds again', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ chatId }) => useRevealHold(chatId, { messages: false, detail: true }), { initialProps: { chatId: 'c1' } });
    act(() => void vi.advanceTimersByTime(REVEAL_CAP_MS));
    expect(result.current).toBe(false);
    rerender({ chatId: 'c2' });
    expect(result.current).toBe(true);
  });
});

describe('useOpenPageSettled', () => {
  it('a chat closed and opened again starts unanswered; an answer for another chat is ignored', () => {
    // Arrange
    const { result, rerender } = renderHook(({ selected }) => useOpenPageSettled(selected), { initialProps: { selected: 'c1' as string | null } });
    // Act
    act(() => result.current[1]('other'));
    expect(result.current[0]).toBe(false);
    act(() => result.current[1]('c1'));
    expect(result.current[0]).toBe(true);
    rerender({ selected: null });
    rerender({ selected: 'c1' });
    // Assert
    expect(result.current[0]).toBe(false);
  });
});

describe('layoutSettled', () => {
  it('waits while the height still changes', () => {
    expect(layoutSettled({ stableFrames: 0, elapsedMs: 16 })).toBe(false);
    expect(layoutSettled({ stableFrames: SETTLE_FRAMES - 1, elapsedMs: 50 })).toBe(false);
  });

  it('shows once the height held still for the frames it needs', () => {
    expect(layoutSettled({ stableFrames: SETTLE_FRAMES, elapsedMs: 50 })).toBe(true);
  });

  it('never stays hidden past the cap', () => {
    expect(layoutSettled({ stableFrames: 0, elapsedMs: SETTLE_CAP_MS })).toBe(true);
  });
});

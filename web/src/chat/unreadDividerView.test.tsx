import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { rememberUnreadAtOpen, useUnreadDivider } from './unreadDividerView';

const message = (seq: number, senderId: string) => ({ seq, senderId });

describe('useUnreadDivider (IA link 346, the APK\'s «N mensajes no leídos» on the web)', () => {
  it('waits for the messages, then stays put while the chat is read', () => {
    // Arrange
    const { result, rerender } = renderHook(({ list, unread }) => useUnreadDivider('c1', list, 'yo', unread), { initialProps: { list: [] as { seq: number; senderId: string }[], unread: 2 } });
    // Act
    const before = result.current;
    rerender({ list: [message(1, 'ana'), message(2, 'yo'), message(3, 'ana'), message(4, 'ana')], unread: 2 });
    const placed = result.current;
    rerender({ list: [message(1, 'ana'), message(2, 'yo'), message(3, 'ana'), message(4, 'ana'), message(5, 'ana')], unread: 0 });
    // Assert
    expect(before).toBeNull();
    expect(placed).toEqual({ beforeId: '3', label: '2 mensajes no leídos' });
    expect(result.current).toEqual(placed);
  });

  it('takes the unread the tapped row had: the summary already says 0 when the list mounts', () => {
    rememberUnreadAtOpen('c3', 1);
    const { result } = renderHook(() => useUnreadDivider('c3', [message(1, 'ana'), message(2, 'ana')], 'yo', 0));
    expect(result.current).toEqual({ beforeId: '2', label: '1 mensaje no leído' });
  });

  it('nothing when the chat opened read', () => {
    const { result } = renderHook(() => useUnreadDivider('c2', [message(1, 'ana')], 'yo', 0));
    expect(result.current).toBeNull();
  });
});

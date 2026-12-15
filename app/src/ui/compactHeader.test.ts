import { describe, expect, it } from 'vitest';
import { COMPACT_AFTER_DP, EXPAND_AT_DP, nextCompactHeader, unreadLine } from './compactHeader';

describe('nextCompactHeader', () => {
  it('turns compact once the list scrolls past the large title', () => {
    // Arrange
    const before = false;
    // Act
    const after = nextCompactHeader(before, COMPACT_AFTER_DP + 1);
    // Assert
    expect(after).toBe(true);
  });

  it('stays large while the scroll is short', () => {
    expect(nextCompactHeader(false, COMPACT_AFTER_DP)).toBe(false);
    expect(nextCompactHeader(false, 0)).toBe(false);
  });

  it('stays compact until the list is back at the top (no flicker near the edge)', () => {
    expect(nextCompactHeader(true, COMPACT_AFTER_DP - 10)).toBe(true);
    expect(nextCompactHeader(true, EXPAND_AT_DP + 1)).toBe(true);
    expect(nextCompactHeader(true, EXPAND_AT_DP)).toBe(false);
  });

  it('treats the pull-to-refresh overscroll as the top', () => {
    expect(nextCompactHeader(true, -40)).toBe(false);
  });

  it('ignores a broken offset', () => {
    expect(nextCompactHeader(true, Number.NaN)).toBe(true);
    expect(nextCompactHeader(false, Number.NaN)).toBe(false);
  });
});

describe('unreadLine', () => {
  it('says how many chats wait', () => {
    expect(unreadLine(5)).toBe('5 sin leer');
    expect(unreadLine(1)).toBe('1 sin leer');
  });

  it('says everything is read instead of «0 sin leer»', () => {
    expect(unreadLine(0)).toBe('Todo leído');
  });
});

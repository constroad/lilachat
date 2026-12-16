import { describe, expect, it } from 'vitest';
import { COMPACT_FADE_FROM_PX, COMPACT_HEADER_AFTER_PX, compactBarOpacity, compactHeaderShown, unreadLine } from './phoneListLayout';

describe('the compact bar of the phone list (prototype `.mini`)', () => {
  it('stays hidden while the big «Chats» title is still on screen', () => {
    expect(compactHeaderShown(0)).toBe(false);
    expect(compactHeaderShown(COMPACT_HEADER_AFTER_PX)).toBe(false);
  });

  it('fades in once the title scrolled out under it', () => {
    expect(compactHeaderShown(COMPACT_HEADER_AFTER_PX + 1)).toBe(true);
    expect(compactHeaderShown(2000)).toBe(true);
  });

  it('ignores a bounce above the top and a broken reading', () => {
    expect(compactHeaderShown(-40)).toBe(false);
    expect(compactHeaderShown(Number.NaN)).toBe(false);
  });
});

describe('the compact bar fades with the scroll (José 15/12: no jump)', () => {
  it('moves a little per pixel, never in one step', () => {
    // Arrange
    const values = Array.from({ length: 200 }, (_, px) => compactBarOpacity(px));
    // Act
    const steps = values.slice(1).map((value, index) => value - values[index]!);
    // Assert
    expect(Math.max(...steps)).toBeLessThanOrEqual(1 / (COMPACT_HEADER_AFTER_PX - COMPACT_FADE_FROM_PX) + 1e-9);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
  });

  it('is clear at the top, solid once the title is gone, and ends where the bar becomes tappable', () => {
    expect(compactBarOpacity(0)).toBe(0);
    expect(compactBarOpacity(-40)).toBe(0);
    expect(compactBarOpacity(Number.NaN)).toBe(0);
    expect(compactBarOpacity(COMPACT_HEADER_AFTER_PX)).toBe(1);
    expect(compactBarOpacity(2000)).toBe(1);
  });
});

describe('the line under «Chats»', () => {
  it('says how many chats have something unread', () => {
    expect(unreadLine(5)).toBe('5 sin leer');
    expect(unreadLine(1)).toBe('1 sin leer');
  });

  it('says everything is read instead of «0 sin leer», like the APK, and never a negative count', () => {
    expect(unreadLine(0)).toBe('Todo leído');
    expect(unreadLine(-3)).toBe('Todo leído');
  });
});

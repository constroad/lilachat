import { describe, expect, it } from 'vitest';
import { COMPACT_HEADER_AFTER_PX, compactHeaderShown, unreadLine } from './phoneListLayout';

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

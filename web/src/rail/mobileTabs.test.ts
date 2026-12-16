import { describe, expect, it } from 'vitest';
import { activeMobileTab, barPlaceOf, MAX_MOBILE_TABS, mobileTabsFor } from './mobileTabs';

describe('the phone\'s floating bar (One UI redesign, José 15/12)', () => {
  it('personal: Chats, Llamadas, Pendientes and Encuestas; Ajustes left for the avatar', () => {
    // Arrange
    const place = barPlaceOf(null);
    // Act
    const tabs = mobileTabsFor(place);
    // Assert
    expect(tabs).toEqual(['chats', 'calls', 'agenda', 'encuestas']);
    expect(tabs).not.toContain('ajustes');
  });

  it('in a space: Chats, Llamadas and Directorio; Menciones only in the prospects one, and never more than four', () => {
    // Arrange
    const place = barPlaceOf({});
    // Act
    const tabs = mobileTabsFor(place);
    // Assert
    expect(tabs).toEqual(['chats', 'calls', 'directory']);
    const prospects = mobileTabsFor(barPlaceOf({ prospects: true }));
    expect(prospects).toEqual(['chats', 'calls', 'directory', 'mentions']);
    for (const bar of [prospects, mobileTabsFor('personal')]) expect(bar.length).toBeLessThanOrEqual(MAX_MOBILE_TABS);
  });

  it('lights what is open: the calls, the agenda or its polls, the space\'s directory or mentions', () => {
    expect(activeMobileTab({ creating: { tipo: 'llamadas' }, spaceOverlay: null })).toBe('calls');
    expect(activeMobileTab({ creating: { tipo: 'agenda' }, spaceOverlay: null })).toBe('agenda');
    expect(activeMobileTab({ creating: { tipo: 'agenda', pestana: 'encuestas' }, spaceOverlay: null })).toBe('encuestas');
    expect(activeMobileTab({ creating: null, spaceOverlay: 'directory' })).toBe('directory');
    expect(activeMobileTab({ creating: null, spaceOverlay: 'mentions' })).toBe('mentions');
  });

  it('falls back to Chats: nothing open, another overlay, or the threads (no tab of their own)', () => {
    expect(activeMobileTab({ creating: null, spaceOverlay: null })).toBe('chats');
    expect(activeMobileTab({ creating: { tipo: 'chat' }, spaceOverlay: null })).toBe('chats');
    expect(activeMobileTab({ creating: null, spaceOverlay: 'threads' })).toBe('chats');
  });

  it('what was opened from the bar wins over a space overlay left behind', () => {
    expect(activeMobileTab({ creating: { tipo: 'llamadas' }, spaceOverlay: 'mentions' })).toBe('calls');
  });
});

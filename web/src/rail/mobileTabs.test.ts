import { describe, expect, it } from 'vitest';
import { activeMobileTab, MAX_MOBILE_TABS, mobileTabsFor } from './mobileTabs';

describe('the phone\'s floating bar (One UI redesign, José 15/12)', () => {
  it('personal: Chats, Llamadas, Pendientes and Encuestas; Ajustes left for the avatar', () => {
    // Arrange
    const inSpace = false;
    // Act
    const tabs = mobileTabsFor(inSpace);
    // Assert
    expect(tabs).toEqual(['chats', 'calls', 'agenda', 'encuestas']);
    expect(tabs).not.toContain('ajustes');
  });

  it('in a space: Chats, Llamadas, Directorio and Menciones, never more than four', () => {
    // Arrange
    const inSpace = true;
    // Act
    const tabs = mobileTabsFor(inSpace);
    // Assert
    expect(tabs).toEqual(['chats', 'calls', 'directory', 'mentions']);
    expect(tabs.length).toBeLessThanOrEqual(MAX_MOBILE_TABS);
    expect(mobileTabsFor(false).length).toBeLessThanOrEqual(MAX_MOBILE_TABS);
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

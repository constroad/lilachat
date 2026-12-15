import { describe, expect, it } from 'vitest';
import { tabAfterModeChange, tabsFor } from './bottomTabs';

/** José, 21/10: in a company space the bar still showed the personal one (design `e-07-lista-espacio`). */
describe('bottom tabs', () => {
  it('personal: Chats, Pendientes, Encuestas (Ajustes opens from the avatar, One UI 15/12)', () => {
    expect(tabsFor(false)).toEqual(['chats', 'agenda', 'encuestas']);
  });

  it('in a company space: Chats, Directorio, Menciones', () => {
    expect(tabsFor(true)).toEqual(['chats', 'directory', 'mentions']);
  });

  it('never shows Ajustes: the avatar is its only entry', () => {
    expect(tabsFor(false)).not.toContain('ajustes');
    expect(tabsFor(true)).not.toContain('ajustes');
  });

  it('a tab the new bar does not have goes back to Chats', () => {
    expect(tabAfterModeChange('agenda', true)).toBe('chats');
    expect(tabAfterModeChange('encuestas', true)).toBe('chats');
    expect(tabAfterModeChange('directory', false)).toBe('chats');
  });

  it('a tab both modes have stays, Ajustes included', () => {
    expect(tabAfterModeChange('ajustes', true)).toBe('ajustes');
    expect(tabAfterModeChange('ajustes', false)).toBe('ajustes');
    expect(tabAfterModeChange('chats', false)).toBe('chats');
  });
});

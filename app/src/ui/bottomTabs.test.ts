import { describe, expect, it } from 'vitest';
import { barPlaceOf, tabAfterModeChange, tabsFor } from './bottomTabs';

/** José, 21/10: in a company space the bar still showed the personal one (design `e-07-lista-espacio`). */
describe('bottom tabs', () => {
  it('personal: Chats, Llamadas, Pendientes, Encuestas (Ajustes opens from the avatar, One UI 15/12)', () => {
    expect(tabsFor('personal')).toEqual(['chats', 'calls', 'agenda', 'encuestas']);
  });

  it('in a company space: Chats, Llamadas, Directorio (Menciones lives in its card on the list, José 16/12)', () => {
    expect(tabsFor('space')).toEqual(['chats', 'calls', 'directory']);
  });

  it('a space of prospects keeps Menciones: its list has no «Menciones» card', () => {
    expect(tabsFor('prospects')).toEqual(['chats', 'calls', 'directory', 'mentions']);
  });

  it('the place comes from the open space', () => {
    expect(barPlaceOf(null)).toBe('personal');
    expect(barPlaceOf({})).toBe('space');
    expect(barPlaceOf({ prospects: true })).toBe('prospects');
  });

  it('never shows Ajustes: the avatar is its only entry', () => {
    for (const place of ['personal', 'space', 'prospects'] as const) expect(tabsFor(place)).not.toContain('ajustes');
  });

  it('a tab the new bar does not have goes back to Chats', () => {
    expect(tabAfterModeChange('agenda', 'space')).toBe('chats');
    expect(tabAfterModeChange('encuestas', 'space')).toBe('chats');
    expect(tabAfterModeChange('directory', 'personal')).toBe('chats');
    expect(tabAfterModeChange('mentions', 'space')).toBe('chats');
  });

  it('the Agenda a notice opened stays when the start enters its space; any other change still goes to Chats (16/12)', () => {
    expect(tabAfterModeChange('agenda', 'space', 'agenda')).toBe('agenda');
    expect(tabAfterModeChange('encuestas', 'space', 'agenda')).toBe('chats');
    expect(tabAfterModeChange('agenda', 'space', null)).toBe('chats');
  });

  it('a tab both modes have stays, Ajustes and Llamadas included', () => {
    expect(tabAfterModeChange('ajustes', 'space')).toBe('ajustes');
    expect(tabAfterModeChange('ajustes', 'personal')).toBe('ajustes');
    expect(tabAfterModeChange('calls', 'space')).toBe('calls');
    expect(tabAfterModeChange('chats', 'personal')).toBe('chats');
  });
});

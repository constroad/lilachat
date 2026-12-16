import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyTheme, isDark, readThemeChoice, THEME_KEY, toggledTheme } from './tema';

describe('the theme', () => {
  it('«Sistema» follows the operating system; the others are fixed', () => {
    expect(isDark('system', true)).toBe(true);
    expect(isDark('system', false)).toBe(false);
    expect(isDark('dark', false)).toBe(true);
    expect(isDark('light', true)).toBe(false);
  });

  it('reads the saved choice, «Sistema» when there is none or it is unknown or the storage fails', () => {
    expect(readThemeChoice({ getItem: (key) => (key === THEME_KEY ? 'dark' : null) })).toBe('dark');
    expect(readThemeChoice({ getItem: () => null })).toBe('system');
    expect(readThemeChoice({ getItem: () => 'purple' })).toBe('system');
    expect(readThemeChoice({ getItem: () => { throw new Error('blocked'); } })).toBe('system');
  });
});

/** José 16/12: «¿por qué la PWA se ve morada arriba y abajo?» */
describe('the colors of the installed web', () => {
  const read = (name: string) => JSON.parse(readFileSync(join(__dirname, '..', '..', 'public', name), 'utf8')) as Record<string, unknown>;

  it('each mode has its manifest: the same app, on the background of that mode', () => {
    const { colors } = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'shared', 'tokens.json'), 'utf8')) as { colors: Record<'light' | 'dark', { background: string }> };
    const light = read('manifest.json');
    const dark = read('manifest-dark.json');
    expect([light.theme_color, light.background_color]).toEqual([colors.light.background, colors.light.background]);
    expect(dark).toEqual({ ...light, theme_color: colors.dark.background, background_color: colors.dark.background });
  });

  it('choosing a mode changes the bars and the manifest', () => {
    document.head.innerHTML = '<meta name="theme-color" content=""><link rel="manifest" href="/manifest.json">';
    document.documentElement.style.setProperty('--c-background', '0 0 0');
    applyTheme('dark');
    expect(document.querySelector('meta')).toHaveAttribute('content', 'rgb(0, 0, 0)');
    expect(document.querySelector('link')).toHaveAttribute('href', '/manifest-dark.json');
    applyTheme('light');
    expect(document.querySelector('link')).toHaveAttribute('href', '/manifest.json');
    document.head.innerHTML = '';
  });
});

/** José, 21/10: «no hay botón para cambiar el theme dark o light» (it was only in Ajustes). */
describe('the light/dark button', () => {
  it('switches to the opposite of what is on screen, also from «Sistema»', () => {
    expect(toggledTheme('light', false)).toBe('dark');
    expect(toggledTheme('dark', false)).toBe('light');
    expect(toggledTheme('system', true)).toBe('light');
    expect(toggledTheme('system', false)).toBe('dark');
  });
});


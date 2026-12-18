import { describe, expect, it } from 'vitest';
import { WAIT_SLOW_MS, waitLine, waitWords } from './waitLine.js';
import { PENDING_GIVE_UP_MS } from './botCommands.js';

const lila = { appName: 'Lila', command: 'lila' };

describe('what the wait says while an app works', () => {
  it('says who works, in Spanish, never three bare dots', () => {
    expect(waitWords(lila)).toBe('Lila está trabajando…');
    expect(waitWords({ appName: 'Inframaq', command: '', action: 'Registrar consumo' })).toBe('Inframaq está trabajando…');
  });

  it('says what it does only when that is what happens', () => {
    expect(waitWords({ appName: 'Inframaq', command: 'clima' })).toBe('Consultando el clima…');
  });

  it('counts the real seconds since it was asked', () => {
    expect(waitLine(lila, 1_000, 1_400).seconds).toBe('');
    expect(waitLine(lila, 1_000, 13_200).seconds).toBe('12 s');
    expect(waitLine(lila, undefined, 13_200).seconds).toBe('');
  });

  it('says when it takes longer than usual, before the screen gives up', () => {
    expect(waitLine(lila, 0, WAIT_SLOW_MS - 1).slow).toBe(false);
    expect(waitLine(lila, 0, WAIT_SLOW_MS).slow).toBe(true);
    expect(WAIT_SLOW_MS).toBeLessThan(PENDING_GIVE_UP_MS);
  });
});

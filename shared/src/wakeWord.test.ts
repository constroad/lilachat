import { describe, expect, it } from 'vitest';
import { heardWakeWord } from './wakeWord.js';

describe('the «Hey Obrix» wake word (José 18/12)', () => {
  it.each(['hey Obrix', 'Hey, Obrix', 'oye obrix', 'ey obrix', 'hola Obrix', 'HOLA OBRIX!', 'oye, obrix, anota un gasto', 'hey obrix registra un adelanto'])('hears a greeting and the name: %s', (said) => {
    expect(heardWakeWord(said)).toBe(true);
  });

  it.each(['hey obrics', 'oye orbix', 'hola obrick', 'ey Óbrix', 'hey obriks'])('hears what a recognizer writes for the name: %s', (said) => {
    expect(heardWakeWord(said)).toBe(true);
  });

  it('hears the name at the start of a phrase', () => {
    expect(heardWakeWord('Obrix')).toBe(true);
    expect(heardWakeWord('obrix, registra un gasto')).toBe(true);
    expect(heardWakeWord('listo. obrix anota esto')).toBe(true);
  });

  it('does not fire on the name in the middle of a sentence', () => {
    expect(heardWakeWord('le dije a obrix que anote el gasto')).toBe(false);
    expect(heardWakeWord('el obrix de ayer')).toBe(false);
  });

  it('does not fire on a longer word that holds the name', () => {
    expect(heardWakeWord('hey obrixes')).toBe(false);
    expect(heardWakeWord('subrix')).toBe(false);
    expect(heardWakeWord('hola obrixeta')).toBe(false);
    expect(heardWakeWord('obrixes anota')).toBe(false);
  });

  it('does not fire on a greeting alone or on other words', () => {
    expect(heardWakeWord('hey')).toBe(false);
    expect(heardWakeWord('hola buenas tardes')).toBe(false);
    expect(heardWakeWord('oye anota un gasto de 50 soles')).toBe(false);
    expect(heardWakeWord('')).toBe(false);
    expect(heardWakeWord('   ')).toBe(false);
  });
});

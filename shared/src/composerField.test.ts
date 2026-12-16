import { describe, expect, it } from 'vitest';
import { clearNeedsRemount, mountToReturn, draftToRestore, fieldAfterBackspace, fieldAfterChange, fieldAfterInsert, fieldAfterSelection, fieldAfterWrite, selectionOfChange, selectionWithin } from './composerField.js';
import { deleteBeforeCursor, insertarEnTexto } from './textoDelComposer.js';

/** José 30/11: placing the caret in the middle to edit erased text he did not touch. */
describe('selectionWithin', () => {
  it('keeps a caret that fits and clamps one measured on a longer text', () => {
    expect(selectionWithin('hola', { start: 2, end: 2 })).toEqual({ start: 2, end: 2 });
    expect(selectionWithin('hola', { start: 9, end: 12 })).toEqual({ start: 4, end: 4 });
  });

  it('orders a reversed range and puts a missing caret at the end', () => {
    expect(selectionWithin('hola mundo', { start: 7, end: 3 })).toEqual({ start: 3, end: 7 });
    expect(selectionWithin('hola', null)).toEqual({ start: 4, end: 4 });
    expect(selectionWithin('hola', { start: Number.NaN, end: 1 })).toEqual({ start: 4, end: 4 });
  });
});

describe('selectionOfChange', () => {
  it('reads the caret Android sends with the change, and nothing else', () => {
    expect(selectionOfChange({ text: 'ab', selection: { start: 1, end: 1 } })).toEqual({ start: 1, end: 1 });
    expect(selectionOfChange({ text: 'ab' })).toBeNull();
    expect(selectionOfChange({ selection: { start: '1', end: 1 } })).toBeNull();
    expect(selectionOfChange(null)).toBeNull();
  });
});

describe('a mid-text edit', () => {
  it('a keystroke in the middle keeps the caret there, so the panel adds right after it', () => {
    // Arrange: caret after the first word, one letter typed there
    const typed = fieldAfterChange({ text: 'hola mundo', selection: { start: 4, end: 4 } }, 'holaX mundo', { start: 5, end: 5 });
    // Act
    const withEmoji = insertarEnTexto(typed.text, typed.selection, '😀');
    // Assert
    expect(withEmoji).toEqual({ texto: 'holaX😀 mundo', cursor: 7 });
  });

  it('without a caret in the change, the last one is kept inside the new text', () => {
    const typed = fieldAfterChange({ text: 'hola mundo', selection: { start: 4, end: 4 } }, 'ho', null);
    expect(typed).toEqual({ text: 'ho', selection: { start: 2, end: 2 } });
  });

  it('a tap that moves the caret is kept for the text the field has', () => {
    const moved = fieldAfterSelection({ text: 'hola mundo', selection: { start: 10, end: 10 } }, { start: 2, end: 2 });
    expect(moved.selection).toEqual({ start: 2, end: 2 });
  });

  it('after the app writes the field, an old selected range never deletes the new text', () => {
    // Arrange: a word was selected in the text before; a draft replaces it
    const written = fieldAfterWrite('borrador nuevo');
    // Act: the emoji panel's backspace
    const remaining = deleteBeforeCursor(written.text, written.selection);
    // Assert: only the last letter goes
    expect(written.selection).toEqual({ start: 14, end: 14 });
    expect(remaining.texto).toBe('borrador nuev');
  });

  it('a write with a caret leaves it there, clamped to the text', () => {
    expect(fieldAfterWrite('hola', 2).selection).toEqual({ start: 2, end: 2 });
    expect(fieldAfterWrite('hola', 99).selection).toEqual({ start: 4, end: 4 });
    expect(fieldAfterWrite('').selection).toEqual({ start: 0, end: 0 });
  });
});

describe('draftToRestore', () => {
  it('a saved draft fills an untouched field', () => {
    expect(draftToRestore('hola', false)).toBe('hola');
  });

  it('arriving after the person typed, it never replaces what was written', () => {
    expect(draftToRestore('borrador viejo', true)).toBeNull();
  });
});

describe('the emoji panel in the middle of a text (thread replies, José 10/12)', () => {
  const middle = fieldAfterSelection({ text: 'Hola mundo', selection: { start: 10, end: 10 } }, { start: 4, end: 4 });

  it('puts the emoji at the caret and leaves the caret after it', () => {
    expect(fieldAfterInsert(middle, '👍')).toEqual({ text: 'Hola👍 mundo', selection: { start: 6, end: 6 } });
  });

  it('two in a row stay together, in order', () => {
    expect(fieldAfterInsert(fieldAfterInsert(middle, 'a'), 'b').text).toBe('Holaab mundo');
  });

  it('replaces what is selected', () => {
    expect(fieldAfterInsert({ text: 'Hola mundo', selection: { start: 5, end: 10 } }, '🌎').text).toBe('Hola 🌎');
  });

  it('the backspace deletes before the caret, not the end', () => {
    expect(fieldAfterBackspace(middle)).toEqual({ text: 'Hol mundo', selection: { start: 3, end: 3 } });
    expect(fieldAfterBackspace({ text: 'Hola', selection: { start: 0, end: 0 } }).text).toBe('Hola');
  });
});

describe('clearNeedsRemount (José 16/12: the keyboard closed and opened on a send)', () => {
  it('a typed text is cleared in place: the keyboard never moves', () => {
    expect(clearNeedsRemount('', true)).toBe(false);
    expect(clearNeedsRemount('a draft', true)).toBe(false);
  });
  it('a text the app put, sent untouched, is the one the phone does not clear', () => {
    expect(clearNeedsRemount('a draft', false)).toBe(true);
    expect(clearNeedsRemount('', false)).toBe(false);
  });
});

describe('mountToReturn: the field comes back after a voice note (16/12)', () => {
  it('sent since the app wrote: it comes back empty, not with the sent text', () => {
    expect(mountToReturn({ text: 'hola 😀 mundo', version: 3, focus: true }, '')).toEqual({ text: '', version: 4, focus: false });
  });
  it('typed since the app wrote: it comes back with what is written', () => {
    expect(mountToReturn({ text: 'hola', version: 1, focus: false }, 'hola a todos').text).toBe('hola a todos');
  });
  it('a field that already says the same is left as it is', () => {
    const mount = { text: '', version: 2, focus: false };
    expect(mountToReturn(mount, '')).toBe(mount);
  });
});

import { deleteBeforeCursor, insertarEnTexto, type Seleccion } from './textoDelComposer.js';

/**
 * What the APK composer knows of its field, which is not controlled (FL12):
 * the text and a caret measured on THAT text. Every edit made by the app (an
 * emoji, the panel's backspace, a mention, a shortcode) splices the text at
 * this caret, so a caret left over from another text replaced or deleted the
 * wrong range (José 30/11: editing in the middle erased text). PURE.
 */
export type ComposerField = { text: string; selection: Seleccion };

const caretAt = (position: number): Seleccion => ({ start: position, end: position });

/** Inside the text and ordered; without a usable caret, at the end. */
export function selectionWithin(text: string, selection: Seleccion | null | undefined): Seleccion {
  if (!selection || !Number.isFinite(selection.start) || !Number.isFinite(selection.end)) return caretAt(text.length);
  const start = Math.max(0, Math.min(selection.start, selection.end, text.length));
  const end = Math.max(start, Math.min(Math.max(selection.start, selection.end), text.length));
  return { start, end };
}

/** Android sends the caret together with each change (`nativeEvent.selection`); other platforms do not. */
export function selectionOfChange(nativeEvent: unknown): Seleccion | null {
  if (typeof nativeEvent !== 'object' || nativeEvent === null) return null;
  const selection = (nativeEvent as { selection?: unknown }).selection;
  if (typeof selection !== 'object' || selection === null) return null;
  const { start, end } = selection as { start?: unknown; end?: unknown };
  return typeof start === 'number' && typeof end === 'number' ? { start, end } : null;
}

/** A keystroke: the text and the caret of the same native change; without one, the last caret kept inside. */
export function fieldAfterChange(field: ComposerField, text: string, selection: Seleccion | null): ComposerField {
  return { text, selection: selectionWithin(text, selection ?? field.selection) };
}

/** The caret moved without a change (a tap in the middle, a long press). */
export function fieldAfterSelection(field: ComposerField, selection: Seleccion): ComposerField {
  return { text: field.text, selection: selectionWithin(field.text, selection) };
}

/** The app wrote the field (draft, message to edit, emoji, empty after sending): the caret is where it was put, at the end by default. */
export function fieldAfterWrite(text: string, caret = text.length): ComposerField {
  return { text, selection: selectionWithin(text, caretAt(caret)) };
}

/** The emoji panel puts one where the caret is (or over what is selected), never at the end (José 10/12: the middle of a thread reply). */
export function fieldAfterInsert(field: ComposerField, fragment: string): ComposerField {
  const { texto, cursor } = insertarEnTexto(field.text, selectionWithin(field.text, field.selection), fragment);
  return fieldAfterWrite(texto, cursor);
}

/** The panel's backspace: what is selected, or the character before the caret. */
export function fieldAfterBackspace(field: ComposerField): ComposerField {
  const { texto, cursor } = deleteBeforeCursor(field.text, selectionWithin(field.text, field.selection));
  return fieldAfterWrite(texto, cursor);
}

/** The saved draft only fills a field nobody typed in since it opened: arriving late, it never replaces what was written. */
export function draftToRestore(saved: string, typedSinceOpen: boolean): string | null {
  return typedSinceOpen ? null : saved;
}

/**
 * Emptying the field: the phone clears it, unless it still holds exactly what
 * the app mounted it with. That one ignored the clear and kept the text just
 * sent (emulator, 19/10): it is mounted again. Always mounting it often closed
 * and opened the keyboard on a send (José 16/12).
 */
export function clearNeedsRemount(mountedWith: string, typedSince: boolean): boolean {
  return mountedWith !== '' && !typedSince;
}

/**
 * The field leaves the screen for a moment (recording a voice note) and is
 * mounted again later: it must come back with what is written now and without
 * taking the keyboard. It came back with the last text the app had put, already
 * sent (emulator, 16/12).
 */
export function mountToReturn<M extends { text: string; version: number; focus: boolean }>(mount: M, written: string): { text: string; version: number; focus: boolean } {
  if (mount.text === written && !mount.focus) return mount;
  return { text: written, version: mount.version + 1, focus: false };
}

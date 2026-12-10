import { useEffect, useRef, useState } from 'react';
import type { NativeSyntheticEvent, TextInput, TextInputSelectionChangeEventData } from 'react-native';
import { fieldAfterBackspace, fieldAfterChange, fieldAfterInsert, fieldAfterSelection, fieldAfterWrite, selectionOfChange, type ComposerField } from '@lilachat/shared';

/**
 * When the caret is placed after a remount. A field that takes focus on mounting
 * sends the caret to the end when it gets it, sometimes later than the last pass
 * (3 of 8 in the emulator, 10/12): `placeOnFocus` covers that one.
 */
const CARET_PASSES_MS = [0, 150];

type Mount = { text: string; version: number; focus: boolean; caret?: number };

/**
 * The thread's reply field, with the same rules as the chat composer
 * (`composerField`). José 10/12: correcting the middle of a reply failed. The
 * field was controlled by a screen that redraws on every key, the emoji panel
 * wrote at the end, and a mention spliced a text from before. Now the phone
 * owns what is typed; the app remounts it only to write (a draft, an edit, an
 * emoji, a mention), and text and caret always describe the same content.
 */
export function useThreadField(onText: (text: string) => void) {
  const input = useRef<TextInput>(null);
  const field = useRef<ComposerField>(fieldAfterWrite(''));
  const [text, setText] = useState('');
  /** Where the caret goes once the field just mounted gets its focus. */
  const caretOnFocus = useRef<number | null>(null);
  const [mount, setMount] = useState<Mount>({ text: '', version: 0, focus: false });

  const show = (next: ComposerField, options: { focus: boolean; caret?: number }) => {
    field.current = next;
    caretOnFocus.current = options.focus ? (options.caret ?? null) : null;
    setText(next.text);
    setMount((before) => ({ text: next.text, version: before.version + 1, ...options }));
  };
  const focused = () => input.current?.isFocused() ?? false;
  /** The app puts a whole text: a draft, the reply to edit, nothing after sending. */
  const write = (value: string, focus = focused()) => show(fieldAfterWrite(value), { focus });
  /** The app edits what is written, and the caret stays where the edit left it. */
  const edit = (next: ComposerField) => {
    show(next, { focus: focused(), caret: next.selection.end });
    onText(next.text);
  };

  useEffect(() => {
    const { caret } = mount;
    if (caret === undefined) return;
    const written = mount.text;
    const place = () => {
      // Typing already began: the caret is the person's.
      if (field.current.text === written) input.current?.setSelection(caret, caret);
    };
    const timers = CARET_PASSES_MS.map((delay) => setTimeout(place, delay));
    return () => timers.forEach(clearTimeout);
  }, [mount]);

  return {
    input,
    text,
    /** What is written right now, for handlers that run before the next render. */
    latest: () => field.current.text,
    write,
    complete: (value: string, caret: number) => edit(fieldAfterWrite(value, caret)),
    insert: (fragment: string) => edit(fieldAfterInsert(field.current, fragment)),
    backspace: () => edit(fieldAfterBackspace(field.current)),
    /** The field got its focus: once per remount, so a later tap keeps its own place. */
    placeOnFocus: () => {
      const caret = caretOnFocus.current;
      caretOnFocus.current = null;
      if (caret !== null) setTimeout(() => input.current?.setSelection(caret, caret), 0);
    },
    /** The `key` goes apart: React does not take it from a spread. */
    version: mount.version,
    props: {
      defaultValue: mount.text,
      autoFocus: mount.focus,
      // Android sends the caret with the text of the same key; it runs right before `onChangeText`.
      onChange: (event: { nativeEvent: { text: string } }) => {
        caretOnFocus.current = null;
        field.current = fieldAfterChange(field.current, event.nativeEvent.text, selectionOfChange(event.nativeEvent));
      },
      onChangeText: (value: string) => {
        setText(value);
        onText(value);
      },
    },
    moveCaret: (event: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
      field.current = fieldAfterSelection(field.current, event.nativeEvent.selection);
    },
  };
}

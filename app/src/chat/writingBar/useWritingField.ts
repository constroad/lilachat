import { useEffect, useRef, useState, type RefObject } from 'react';
import { Keyboard, type NativeSyntheticEvent, type TextInput, type TextInputSelectionChangeEventData } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { clearNeedsRemount, fieldAfterBackspace, fieldAfterChange, fieldAfterInsert, fieldAfterSelection, fieldAfterWrite, mountToReturn, selectionOfChange, type ComposerField } from '@lilachat/shared';
import { formaDelTexto } from '../campoDeTexto';
import { useFieldCollapse } from './useFieldCollapse';

/**
 * When the caret is placed after a remount. A field that takes focus on mounting
 * sends the caret to the end when it gets it, sometimes later than the last pass
 * (3 of 8 in the emulator, 10/12): `placeOnFocus` covers that one.
 */
const CARET_PASSES_MS = [0, 150];

type Mount = { text: string; version: number; focus: boolean; caret?: number };

/** What the native field is mounted with: it changes only when the app writes. */
function useFieldMount() {
  const [mount, setMount] = useState<Mount>({ text: '', version: 0, focus: false });
  /** The same text, for a `clear` kept from an older render (the screen's handle). */
  const mountedWith = useRef('');
  /** Where the caret goes once the field just mounted gets its focus. */
  const caretOnFocus = useRef<number | null>(null);
  return {
    mount,
    mountedWith,
    caretOnFocus,
    mountWith: (text: string, options: { focus: boolean; caret?: number }) => {
      mountedWith.current = text;
      caretOnFocus.current = options.focus ? (options.caret ?? null) : null;
      setMount((before) => ({ text, version: before.version + 1, ...options }));
    },
    comeBackWith: (text: string) => {
      mountedWith.current = text;
      caretOnFocus.current = null;
      setMount((before) => mountToReturn(before, text));
    },
  };
}

/** The caret goes where the app left it in the field it just mounted. */
function useCaretAfterMount(input: RefObject<TextInput | null>, field: RefObject<ComposerField>, mount: Mount) {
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
  }, [input, field, mount]);
}

/**
 * The one writing field of the app (José 16/12: the same fix should not be made
 * once per screen): the chat and its channels, a thread's replies
 * and a photo's caption. Until then the chat and the thread each had their own.
 *
 * The phone owns what is typed (FL12: with `value`, every key went back and
 * forth and redrew the bar): the text lives in a ref and the only state is its
 * SHAPE, empty or not. The app mounts the field again only to write in it (a
 * draft, an edit, an emoji, a mention), and text and caret always describe the
 * same content (`composerField`).
 *
 * `onText`: what the person types and what the app edits in place. Not a whole
 * text the app puts (`write`) nor an emptied field (`clear`).
 */
export function useWritingField(onText: (text: string) => void) {
  const input = useRef<TextInput>(null);
  const field = useRef<ComposerField>(fieldAfterWrite(''));
  /** Something was typed since the app last wrote: a draft that arrives late must not replace it. */
  const typed = useRef(false);
  const [shape, setShape] = useState(() => formaDelTexto(''));
  const { mount, mountedWith, caretOnFocus, mountWith, comeBackWith } = useFieldMount();
  const { collapseFrom, collapseStyle, pinned } = useFieldCollapse(useReducedMotion());

  const keep = (next: ComposerField) => {
    field.current = next;
    const now = formaDelTexto(next.text);
    setShape((before) => (before.vacio === now.vacio && before.conTexto === now.conTexto ? before : now));
  };
  const show = (next: ComposerField, options: { focus: boolean; caret?: number }) => {
    keep(next);
    typed.current = false;
    mountWith(next.text, options);
  };
  // Back hides the keyboard and leaves the focus: mounting again with it would bring the keyboard back.
  const focused = () => Keyboard.isVisible() && (input.current?.isFocused() ?? false);
  /** The app edits what is written, and the caret stays where the edit left it. */
  const edit = (next: ComposerField) => {
    show(next, { focus: focused(), caret: next.selection.end });
    onText(next.text);
  };

  useCaretAfterMount(input, field, mount);

  return {
    input,
    typed,
    shape,
    /** What is written right now, for handlers that run before the next render. */
    latest: () => field.current.text,
    /** The app puts a whole text: a draft, the message to edit, one that could not be sent. */
    write: (value: string, focus = focused()) => show(fieldAfterWrite(value), { focus }),
    /** Emptied after sending: the keyboard stays, and several lines go back to one little by little. */
    clear: () => {
      const focus = focused();
      const remount = clearNeedsRemount(mountedWith.current, typed.current);
      collapseFrom(input.current);
      if (remount) return show(fieldAfterWrite(''), { focus });
      input.current?.clear();
      keep(fieldAfterWrite(''));
      typed.current = false;
    },
    complete: (value: string, caret: number) => edit(fieldAfterWrite(value, caret)),
    insert: (fragment: string) => edit(fieldAfterInsert(field.current, fragment)),
    backspace: () => edit(fieldAfterBackspace(field.current)),
    /** What `WritingField` needs to draw it. */
    view: {
      mount,
      pinned,
      collapseStyle,
      /** The field leaves the screen (a voice note takes the bar): the mount says what to come back with. */
      leave: () => {
        typed.current = false;
        comeBackWith(field.current.text);
      },
      /** The field got its focus: once per mount, so a later tap keeps its own place. */
      placeOnFocus: () => {
        const caret = caretOnFocus.current;
        caretOnFocus.current = null;
        if (caret !== null) setTimeout(() => input.current?.setSelection(caret, caret), 0);
      },
      // Android sends the caret with the text of the same key; it runs right before `onChangeText`.
      onChange: (event: { nativeEvent: { text: string } }) => {
        caretOnFocus.current = null;
        typed.current = true;
        keep(fieldAfterChange(field.current, event.nativeEvent.text, selectionOfChange(event.nativeEvent)));
      },
      onChangeText: (value: string) => onText(value),
      moveCaret: (event: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
        field.current = fieldAfterSelection(field.current, event.nativeEvent.selection);
      },
    },
  };
}

export type WritingFieldState = ReturnType<typeof useWritingField>;

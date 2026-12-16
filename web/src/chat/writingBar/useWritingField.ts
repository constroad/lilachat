import { useLayoutEffect, useRef, useState } from 'react';
import { insertarEnTexto } from '@lilachat/shared';
import type { Mencionable } from '../SugerenciasDeMencion';
import { useMencionesDelCampo } from '../useMencionesDelCampo';
import { useEmojiShortcode } from '../emojiShortcode/useEmojiShortcode';

type WritingFieldOptions = {
  initial?: string;
  /** Who `@` offers; without it there are no mentions. */
  people?: Mencionable[];
  /** What the person types and what the app edits in place; not a whole text the app puts (`write`). */
  onText?: (text: string) => void;
};

/**
 * The one writing field of the web (José 16/12: the same fix should not be made
 * once per screen), as in the app: the chat and its channels, a
 * thread's replies and a file's caption. Mentions, «:hug», the emoji where the
 * caret was and the height that grows are solved here once.
 */
export function useWritingField({ initial = '', people, onText }: WritingFieldOptions = {}) {
  const [text, setText] = useState(initial);
  const input = useRef<HTMLTextAreaElement>(null);
  const mentions = useMencionesDelCampo(people);
  const emojis = useEmojiShortcode();

  // José 13/11: the field grows with a long text (CSS `field-sizing` where the browser has it).
  useLayoutEffect(() => {
    const field = input.current;
    if (!field || (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content'))) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [text]);

  /** Where the caret goes once the new text is on screen. A frame later (rAF) raced fast typing after a mention (E2E, 20/10). */
  const pendingCaret = useRef<{ at: number; focus: boolean } | null>(initial ? { at: initial.length, focus: false } : null);
  useLayoutEffect(() => {
    const pending = pendingCaret.current;
    if (!pending) return;
    pendingCaret.current = null;
    if (pending.focus) input.current?.focus();
    input.current?.setSelectionRange(pending.at, pending.at);
  }, [text]);

  const edit = (next: string, caret: number) => {
    pendingCaret.current = { at: caret, focus: true };
    setText(next);
    onText?.(next);
  };

  return {
    input,
    text,
    mentions,
    emojis,
    focus: (options?: FocusOptions) => input.current?.focus(options),
    /** The app puts a whole text (a draft, the message to edit, an emptied field), with the caret at its end. */
    write: (next: string) => {
      if (next) pendingCaret.current = { at: next.length, focus: false };
      setText(next);
    },
    /** The app edits what is written, and the caret stays where the edit left it. */
    edit,
    type: (next: string, caret: number) => {
      setText(next);
      onText?.(next);
      mentions.alCambiar(next, caret);
      emojis.onChange(next, caret);
    },
    /** The emoji goes where the caret is, or over what is selected. */
    insert: (emoji: string) => {
      const field = input.current;
      const inserted = insertarEnTexto(text, field ? { start: field.selectionStart, end: field.selectionEnd } : null, emoji);
      edit(inserted.texto, inserted.cursor);
    },
    pickEmoji: (emoji: string) => {
      const done = emojis.pick(text, input.current?.selectionStart ?? text.length, emoji);
      if (done) edit(done.text, done.caret);
    },
    pickMention: (person: Mencionable) => {
      const done = mentions.elegir(text, person);
      if (done) edit(done.texto, done.cursor);
    },
    /** The mentions still in the text that leaves; the chosen ones are forgotten. */
    takeMentions: (sent: string) => {
      const ranges = mentions.mencionesDe(sent);
      const outside = mentions.outside(sent);
      mentions.limpiar();
      return { ranges: ranges.length ? ranges : undefined, outside };
    },
  };
}

export type WritingFieldState = ReturnType<typeof useWritingField>;

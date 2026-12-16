import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { CornerUpLeft, Keyboard, Pencil, Smile, X } from 'lucide-react';
import { hasTouchKeyboard } from '../../ui/touchKeyboard';
import { SugerenciasDeMencion } from '../SugerenciasDeMencion';
import { EmojiSuggestions } from '../emojiShortcode/EmojiSuggestions';
import type { TypedCaption } from '../EnviarArchivos';
import type { WritingFieldState } from './useWritingField';

/**
 * The writing bar, One UI (José 15/12, prototype o9 v5 `composer`): a round
 * glass «+», the pill with the emoji, the field and the camera inside, and the
 * round accent button that sends. The chat, its channels, a thread and the
 * preview of the files use these same pieces (José 16/12): a fix here is a fix
 * in all of them.
 */

/** `glass` floats on the wallpaper; `flat` sits on a dialog, where glass over the same surface would not show. */
type BarTone = 'glass' | 'flat';
/** The floating bar's glass (One UI, prototype `.cb`/`.pill`): the surface a bit see-through, blurred, with a soft shadow. */
const GLASS = 'bg-surface/85 shadow-md backdrop-blur-xl';
const PILL: Record<BarTone, string> = { glass: GLASS, flat: 'bg-background' };

export function WritingBar(props: { children: ReactNode }) {
  return <div className="flex items-end gap-2">{props.children}</div>;
}

/** The round «+» beside the pill. */
export function GlassButton({ className = '', ...button }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...button} className={`${GLASS} grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full text-on-surface transition-transform active:scale-90 ${className}`} />;
}

/** Mic, send or save: round 50 in the accent. Pressing it leaves the focus in the field: taking it closed the phone's keyboard on every message (José 16/12). */
export function SendButton({ className = '', ...button }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" onMouseDown={(event) => event.preventDefault()} {...button} className={`grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full bg-badge text-on-badge shadow-md transition-[transform,opacity] active:scale-90 disabled:opacity-40 ${className}`} />;
}

/** The smile inside the pill; open, it closes the panel or, on a phone, goes back to the keyboard. */
export function EmojiButton(props: { testId: string; open: boolean; onToggle: () => void }) {
  const toKeyboard = hasTouchKeyboard();
  const OpenIcon = toKeyboard ? Keyboard : X;
  return (
    <button
      type="button"
      data-testid={props.testId}
      aria-label={!props.open ? 'Emojis' : toKeyboard ? 'Volver al teclado' : 'Cerrar los emojis'}
      aria-expanded={props.open}
      onClick={props.onToggle}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-on-surface/5 ${props.open ? 'text-primary' : 'text-on-surface-variant'}`}
    >
      {props.open ? <OpenIcon size={22} /> : <Smile size={22} />}
    </button>
  );
}

/** The pill: the files waiting on top and, under them, what leads, the field and what trails. */
export function WritingPill(props: { strip?: ReactNode; lead?: ReactNode; trail?: ReactNode; tone?: BarTone; children: ReactNode }) {
  return (
    <div className={`${PILL[props.tone ?? 'glass']} relative min-h-[50px] min-w-0 flex-1 rounded-[25px] ring-primary/40 focus-within:ring-2`}>
      {props.strip}
      <div className="flex items-end px-[5px] py-[5px]">
        {props.lead}
        {props.children}
        {props.trail}
      </div>
    </div>
  );
}

/**
 * The field with its suggestions over the pill. Enter sends, like in WhatsApp
 * Web; Shift+Enter and an IME mid-word do not. A pasted picture goes to the
 * preview with what was typed as its caption (José 11/11).
 */
export function WritingField(props: {
  field: WritingFieldState;
  testId: string;
  placeholder: string;
  onEnter: () => void;
  onFiles?: (files: File[], typed?: TypedCaption) => void;
  /** The typed caption left with the files. */
  onCaptionSent?: () => void;
  /** A key the screen keeps before the suggestions («/» of the apps). */
  onKeyFirst?: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean;
  onEscape?: () => void;
  onTyped?: (text: string) => void;
  /** False while a reply is edited: an edit carries no mentions. */
  mentions?: boolean;
  autoFocus?: boolean;
}) {
  const { field, mentions: withMentions = true } = props;
  const { mentions, emojis } = field;
  return (
    <>
      <SugerenciasDeMencion opciones={withMentions ? mentions.opciones : []} activa={mentions.activa} onElegir={field.pickMention} />
      <EmojiSuggestions options={emojis.options} active={emojis.active} onPick={field.pickEmoji} />
      <textarea
        ref={field.input}
        data-testid={props.testId}
        rows={1}
        autoFocus={props.autoFocus}
        value={field.text}
        onChange={(event) => {
          const { value } = event.target;
          field.type(value, event.target.selectionStart ?? value.length);
          props.onTyped?.(value);
        }}
        onPaste={(event) => {
          const pasted = [...event.clipboardData.files];
          if (!pasted.length || !props.onFiles) return;
          event.preventDefault();
          const consume = () => {
            field.write('');
            mentions.limpiar();
            props.onCaptionSent?.();
          };
          props.onFiles(pasted, field.text.trim() ? { text: field.text, consume } : undefined);
        }}
        onKeyDown={(event) => {
          if (props.onKeyFirst?.(event)) return;
          // Escape on the suggestions closes only them, not the dialog or the panel around the bar.
          if (emojis.onKey(event, field.pickEmoji) || (withMentions && mentions.alTeclear(event, field.pickMention))) return event.stopPropagation();
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            props.onEnter();
          }
          if (event.key === 'Escape') props.onEscape?.();
        }}
        placeholder={props.placeholder}
        className="block max-h-[40vh] min-h-[40px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-1.5 py-2.5 text-[length:var(--chat-font,14px)] leading-[var(--chat-line,20px)] outline-none [field-sizing:content] placeholder:text-on-surface-variant"
      />
    </>
  );
}

/** «Respondiendo a Ana» or «Editando», with the text cut and an X to leave it. */
export function ContextStrip(props: { kind: 'respuesta' | 'edicion'; title: string; text: string; testId: string; cancelTestId: string; onCancel: () => void }) {
  const Icon = props.kind === 'edicion' ? Pencil : CornerUpLeft;
  return (
    <div data-testid={props.testId} className="mb-2 flex items-center gap-3 rounded-lg border-l-4 border-primary bg-background px-3 py-2">
      <Icon size={16} className="shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-primary">{props.title}</p>
        <p className="truncate text-[13px] text-on-surface-variant">{props.text}</p>
      </div>
      <button type="button" data-testid={props.cancelTestId} aria-label="Cancelar" onClick={props.onCancel} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface">
        <X size={18} />
      </button>
    </div>
  );
}

/** What sits over the bar goes on one card: the bar floats on the wallpaper, and these were drawn for a surface. Empty, it is not drawn. */
export function OverTheBar(props: { children: ReactNode }) {
  return (
    <div data-testid="sobre-la-barra" className="mb-2 rounded-[22px] bg-surface p-2 shadow-md empty:hidden [&>*:last-child]:mb-0">
      {props.children}
    </div>
  );
}

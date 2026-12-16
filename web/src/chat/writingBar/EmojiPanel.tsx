import { Suspense, useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { MOTION_MS } from '@lilachat/shared';
import { lazyChunk } from '../../ui/lazyChunk';
import { useDismiss } from '../../ui/useDismiss';
import { hasTouchKeyboard } from '../../ui/touchKeyboard';
import { onKeyboardOpen } from '../../pwa/visualViewport';
import { useBackCloses } from '../../pwa/useBackCloses';
import { askGifsAvailable } from '../gifs/gifsApi';
import { warmStickers } from '../stickers/useStickers';
import type { StickerChat } from '../stickers/EmojiStickerPanel';
import type { WritingFieldState } from './useWritingField';

const loadPanel = () => import('../stickers/EmojiStickerPanel');
/** Downloaded the first time the panel opens (W2): it is heavy, and most people never open it. */
const EmojiStickerPanel = lazyChunk(loadPanel);
/** Asked to the keyboard and none came (a tablet with a real one): the panel leaves by itself. */
const NO_KEYBOARD_MS = 700;

/** Brings the panel's code while nobody waits for it: on José's phone it opened empty for over a second (16/12). */
function warmEmojiPanel(chat?: StickerChat): () => void {
  const load = () => {
    // A failure here is nobody's problem: opening the panel asks again, and reloads if a deploy replaced it.
    void loadPanel().catch(() => undefined);
    if (!chat) return;
    void askGifsAvailable(chat.jwt);
    warmStickers(chat.jwt, chat.me);
  };
  if (typeof window.requestIdleCallback !== 'function') {
    const wait = setTimeout(load, 1500);
    return () => clearTimeout(wait);
  }
  const asked = window.requestIdleCallback(load, { timeout: 4000 });
  return () => window.cancelIdleCallback(asked);
}

/** Open or not, and what the bar's button does with the keyboard, as in the app (`EmojiToggle`). */
export function useEmojiPanel(field: Pick<WritingFieldState, 'focus' | 'blur'>, chat?: StickerChat) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const waiting = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(waiting.current), [open]);
  const chatId = chat?.chatId;
  useEffect(() => {
    const stop = warmEmojiPanel(chat);
    return () => stop();
  }, [chatId]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => {
    if (!hasTouchKeyboard()) return setOpen((before) => !before);
    if (!open) {
      field.blur();
      return setOpen(true);
    }
    // The keyboard rises over the panel, which leaves once it is up.
    field.focus();
    waiting.current = setTimeout(close, NO_KEYBOARD_MS);
  };
  return { open, close, toggle };
}

type Props = ComponentProps<typeof EmojiStickerPanel> & { open: boolean; onClose: () => void; testId: string; /** The bar's button and field, which do not count as outside. */ keepOpen: string };

/**
 * The emojis and stickers of the writing bar. On a computer, a floating sheet
 * over it: it keeps a phone's width (across the whole chat a sticker cell
 * measured 180 px), a click outside or Escape closes it, and typing keeps it
 * open, like WhatsApp Web (José, 21/10). On a phone it takes the keyboard's
 * place under the bar, as in the app (José 16/12: over the bar, the panel and
 * the keyboard pushed the chat's header out of the screen).
 */
export function EmojiPanel(props: Props) {
  const { open, onClose, testId, keepOpen, ...panel } = props;
  const sheet = useRef<HTMLDivElement>(null);
  const docked = hasTouchKeyboard();
  const shown = useLeaving(open, docked);
  useDismiss(open, sheet, onClose, { ignore: keepOpen });
  useBackCloses(open && docked, onClose);
  useEffect(() => {
    if (!open || !docked) return;
    return onKeyboardOpen(() => {
      // Only the bar's field takes the panel's place; its own search, or the editor of a sticker, keeps it.
      if (document.activeElement?.closest(keepOpen)) onClose();
    });
  }, [open, docked, keepOpen, onClose]);
  if (!shown) return null;
  if (!docked) {
    return (
      <div ref={sheet} data-testid={testId} className="mb-2 md:max-w-[440px]">
        <Suspense fallback={<div className="h-[360px] animate-pulse rounded-[30px] bg-sheet" />}>
          <EmojiStickerPanel {...panel} />
        </Suspense>
      </div>
    );
  }
  return (
    <div ref={sheet} data-testid={testId} data-motion={shown === 'leaving' ? 'out' : shown} className="emoji-dock order-last -mx-2.5 -mb-3 mt-3 overflow-hidden">
      <div className="emoji-dock-body rounded-t-[30px] bg-sheet">
        <Suspense fallback={null}>
          <EmojiStickerPanel {...panel} />
        </Suspense>
      </div>
    </div>
  );
}

/** Docked, the panel slides out before it goes; and it only slides in when there was no keyboard to replace. */
function useLeaving(open: boolean, docked: boolean): false | 'in' | 'still' | 'leaving' {
  const [shown, setShown] = useState<false | 'in' | 'still' | 'leaving'>(false);
  if (open && (!shown || shown === 'leaving')) setShown(document.documentElement.hasAttribute('data-keyboard') ? 'still' : 'in');
  if (!open && shown && shown !== 'leaving') setShown(docked ? 'leaving' : false);
  useEffect(() => {
    if (shown !== 'leaving') return;
    const wait = setTimeout(() => setShown(false), MOTION_MS.screenExit);
    return () => clearTimeout(wait);
  }, [shown]);
  return shown;
}

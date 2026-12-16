import { Suspense, useRef, type ComponentProps } from 'react';
import { lazyChunk } from '../../ui/lazyChunk';
import { useDismiss } from '../../ui/useDismiss';

/** Downloaded the first time the panel opens (W2): it is heavy, and most people never open it. */
const EmojiStickerPanel = lazyChunk(() => import('../stickers/EmojiStickerPanel'));

/**
 * The emojis and stickers over the writing bar: their own floating sheet, not a
 * card inside another (José 16/12, option B). On a computer it keeps a phone's
 * width: across the whole chat a sticker cell measured 180 px. A click outside
 * or Escape closes it; typing in the field keeps it open, like WhatsApp Web
 * (José, 21/10).
 */
export function EmojiPanel(props: ComponentProps<typeof EmojiStickerPanel> & { open: boolean; onClose: () => void; testId: string; /** The bar's button and field, which do not count as outside. */ keepOpen: string }) {
  const { open, onClose, testId, keepOpen, ...panel } = props;
  const sheet = useRef<HTMLDivElement>(null);
  useDismiss(open, sheet, onClose, { ignore: keepOpen });
  if (!open) return null;
  return (
    <div ref={sheet} data-testid={testId} className="mb-2 md:max-w-[440px]">
      <Suspense fallback={<div className="h-[360px] animate-pulse rounded-[30px] bg-sheet" />}>
        <EmojiStickerPanel {...panel} />
      </Suspense>
    </div>
  );
}

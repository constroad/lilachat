import { EllipsisVertical } from 'lucide-react';
import { useRef, type PointerEvent } from 'react';
import { linkRowMetaOf, linkTitleOf, type LinkNoteItem } from '@lilachat/shared';
import { LinkCover } from './linkCardParts';

/**
 * A saved link of «Enlaces» (José 16/12, prototype out_o9/v8): what the post says first and, under it, its network
 * and author. A click opens it; the ⋮ (or a long press on a phone) opens «Mover a».
 */
export type LinkActions = { onOpen: (item: LinkNoteItem) => void; onMore: (item: LinkNoteItem) => void };
type Props = { item: LinkNoteItem; actions: LinkActions };

const LONG_PRESS_MS = 500;

/** A long press on the phone opens «Mover a»; the tap that ends it does not open the link. */
function useLongPress(onLongPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const start = (event: PointerEvent) => {
    fired.current = false;
    if (event.pointerType === 'mouse') return;
    cancel();
    timer.current = setTimeout(() => {
      fired.current = true;
      onLongPress();
    }, LONG_PRESS_MS);
  };
  return { handlers: { onPointerDown: start, onPointerUp: cancel, onPointerLeave: cancel, onPointerCancel: cancel }, fired };
}

function MoreButton({ item, actions }: Props) {
  return (
    <button type="button" data-testid={`mas-enlace-${item.seq}`} aria-label="Más opciones del enlace" aria-haspopup="dialog" onClick={() => actions.onMore(item)} className="grid h-11 w-10 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-on-surface/5">
      <EllipsisVertical size={20} aria-hidden />
    </button>
  );
}

function Words({ item }: { item: LinkNoteItem }) {
  return (
    <>
      <span className="line-clamp-2 text-[15px] font-bold leading-[1.3] text-on-surface">{linkTitleOf(item.link)}</span>
      <span className="mt-[3px] block truncate text-[13px] text-on-surface-variant">{linkRowMetaOf(item.link)}</span>
    </>
  );
}

/** A row of a group's card on a phone (prototype `.lr`), with the fine line from where the text starts. */
export function LinkRow({ item, actions }: Props) {
  const press = useLongPress(() => actions.onMore(item));
  return (
    <li data-testid={`enlace-${item.seq}`} className="relative flex items-center gap-3.5 py-[11px] pl-3 pr-1.5 before:absolute before:left-[88px] before:right-4 before:top-0 before:h-px before:bg-outline/15 first:before:hidden">
      <button type="button" {...press.handlers} onClick={() => !press.fired.current && actions.onOpen(item)} onContextMenu={(event) => event.preventDefault()} className="flex min-w-0 flex-1 items-center gap-3.5 text-left">
        <LinkCover link={item.link} play="corner" className="h-[62px] w-[62px] rounded-2xl" />
        <span className="min-w-0 flex-1"><Words item={item} /></span>
      </button>
      <MoreButton item={item} actions={actions} />
    </li>
  );
}

/** A card of the grid on a computer: the cover on top, as the link's card in the chat. */
export function LinkTile({ item, actions }: Props) {
  return (
    <li data-testid={`enlace-${item.seq}`} className="flex min-w-0 flex-col overflow-hidden rounded-[22px] bg-surface">
      <button type="button" aria-label={linkTitleOf(item.link)} tabIndex={-1} onClick={() => actions.onOpen(item)}>
        <LinkCover link={item.link} play="center" className="h-[150px] w-full" />
      </button>
      <div className="flex flex-1 items-start gap-1 py-2.5 pl-3.5 pr-1">
        <button type="button" onClick={() => actions.onOpen(item)} className="min-w-0 flex-1 text-left hover:underline"><Words item={item} /></button>
        <MoreButton item={item} actions={actions} />
      </div>
    </li>
  );
}

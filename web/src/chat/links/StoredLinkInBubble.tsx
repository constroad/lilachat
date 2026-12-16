import { Folder, FolderX, RotateCw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { linkMetaOf, linkTitleOf, type LinkCard } from '@lilachat/shared';
import type { ChatMessage } from '../types';
import { LinkCover, useLinkPlayer } from './linkCardParts';
import { refreshLinkCard } from './linkNotesApi';
import { useLinkNotes } from './linkNotesStore';
import { MoveLinkSheet } from './MoveLinkSheet';
import { showsLinkSorting, type SortableChat } from './linksChat';

/** The stored card of a message in a chat with its links sorted; deleted or with a file, it is another thing. */
export function storedLinkOf(message: Pick<ChatMessage, 'link' | 'deletedAt' | 'media'>, chat: SortableChat): LinkCard | null {
  return message.link && !message.deletedAt && !message.media && showsLinkSorting(chat) ? message.link : null;
}

type Props = { jwt: string; chatId: string; seq: number; at: string; link: LinkCard; /** Who wrote it, what it answers, «Reenviado». */ heading?: ReactNode; /** The time, when the message is only its link. */ time?: ReactNode };

/**
 * A link in the chat (José 16/12, prototype out_o9/v8 `.lc`): its card with no bubble behind. The cover, what the
 * post says, its network and author; under them, its category (it opens «Mover a») and the time.
 */
export function StoredLinkInBubble({ jwt, chatId, seq, at, link, heading, time }: Props) {
  const { state } = useLinkNotes(jwt, chatId, true);
  const player = useLinkPlayer();
  const [moving, setMoving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [problem, setProblem] = useState('');
  const notes = state.notes;
  const category = notes?.categories.find((one) => one.id === link.categoryId)?.name ?? null;
  const Icon = category ? Folder : FolderX;
  const retry = async () => {
    setRetrying(true);
    const response = await refreshLinkCard(jwt, chatId, seq);
    setRetrying(false);
    setProblem(response.ok ? '' : response.message);
  };
  return (
    // A fixed width, never wider than its column (E2E 18/11: a long author pushed it off screen).
    <div data-testid={`enlace-guardado-${seq}`} className="w-[272px] max-w-full overflow-hidden rounded-[22px] bg-surface text-on-surface">
      {heading ? <div className="px-3.5 pb-1.5 pt-2 empty:hidden">{heading}</div> : null}
      <button type="button" aria-label={`Abrir el enlace: ${linkTitleOf(link)}`} onClick={() => player.open(link.url)} className="block w-full text-left">
        <LinkCover link={link} play="center" className="h-[150px] w-full" />
        <span className="block px-3.5 pb-0.5 pt-[11px]">
          <span className="line-clamp-2 text-[15px] font-bold leading-[1.32]">{linkTitleOf(link)}</span>
          <span className="mt-[3px] block truncate text-[13px] text-on-surface-variant">{linkMetaOf(link)}</span>
        </span>
      </button>
      {problem ? <p className="px-3.5 pt-1 text-[12px] text-error">{problem}</p> : null}
      <div className="flex min-h-[44px] items-center justify-between gap-2 pl-2 pr-3.5">
        <button type="button" data-testid="pastilla-categoria" disabled={!notes} onClick={() => setMoving(true)} aria-label={`Categoría: ${category ?? 'Sin categoría'}. Mover a otra`} className="flex min-h-[44px] min-w-0 items-center gap-1.5 px-1.5 text-[13px] font-bold text-primary disabled:opacity-70">
          <Icon size={18} aria-hidden className="shrink-0" />
          <span className="truncate">{category ?? 'Sin categoría'}</span>
        </button>
        {link.status === 'unreadable' ? (
          <button type="button" data-testid="btn-reintentar-enlace" disabled={retrying} onClick={() => void retry()} className="flex min-h-[44px] shrink-0 items-center gap-1 text-[13px] font-semibold text-on-surface-variant disabled:opacity-60">
            <RotateCw size={14} aria-hidden className={retrying ? 'motion-safe:animate-spin' : ''} /> {retrying ? 'Leyendo…' : 'Reintentar'}
          </button>
        ) : null}
        {time}
      </div>
      {moving && notes ? <MoveLinkSheet jwt={jwt} chatId={chatId} item={{ seq, at, link }} notes={notes} onClose={() => setMoving(false)} /> : null}
      {player.overlay}
    </div>
  );
}

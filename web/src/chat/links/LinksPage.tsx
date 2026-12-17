import { useEffect, useMemo, useState } from 'react';
import { buildCategoryView, linkGroupsOf, linkPageChips, savedLinksLine, type CategoryFilter, type LinkNoteItem } from '@lilachat/shared';
import { CategoryMenu } from './CategoryMenu';
import { orderView, validFilter, type LinkOrder } from './categoryViewModel';
import { useLinkPlayer } from './linkCardParts';
import type { LinkNotes } from './linkNotesApi';
import { useLinkNotes } from './linkNotesStore';
import type { LinkActions } from './LinkRows';
import { CategoryColumn, LinkChips, LinkGroups, LinksEmpty, LinksError, LinksSkeleton, LinksTitle, LinksTopBar, OrderSelect } from './LinksPageParts';
import { useWideScreen } from './linksChat';
import { MoveLinkSheet } from './MoveLinkSheet';
import { useBackCloses } from '../../pwa/useBackCloses';

type Props = { jwt: string; chat: { id: string } & Parameters<typeof savedLinksLine>[1]; onClose: () => void };
const NOTICE_MS = 2000;

/**
 * «Enlaces» (José 16/12, prototype out_o9/v8, option B): a page over the conversation, which stays under it, so
 * going back leaves the chat where it was. Big title, chips and the links in grouped lists; on a computer, the
 * categories in a column and the links in a grid.
 */
export function LinksPage({ jwt, chat, onClose }: Props) {
  const { state, reload } = useLinkNotes(jwt, chat.id, true);
  const [query, setQuery] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const { notes } = state;
  const filled = Boolean(notes?.items.length);
  useBackCloses(query === null ? 1 : 2, () => (query === null ? onClose() : setQuery(null)));
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A sheet or a player over the page closes itself first.
      if (event.key !== 'Escape' || document.querySelector('[role="dialog"]')) return;
      if (query === null) onClose();
      else setQuery(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [query, onClose]);
  return (
    <section data-testid="pagina-enlaces" aria-label="Enlaces" className="oneui-chat-push absolute inset-0 z-20 flex flex-col bg-background">
      <LinksTopBar query={query} onQuery={setQuery} onBack={onClose} onMenu={notes && notes.canEdit !== false ? () => setMenu(true) : undefined} searchable={filled} />
      {notes && filled ? <LinksBody jwt={jwt} chat={chat} notes={notes} query={query ?? ''} menu={menu} onMenuClosed={() => setMenu(false)} /> : (
        <>
          <LinksTitle line="" />
          {notes ? <LinksEmpty onBack={onClose} /> : state.status === 'error' ? <LinksError message={state.message} onRetry={reload} /> : <LinksSkeleton />}
          {notes && menu ? <CategoryMenu jwt={jwt} chatId={chat.id} notes={notes} onClose={() => setMenu(false)} onMerged={() => undefined} /> : null}
        </>
      )}
    </section>
  );
}

function useNotice(): [string, (text: string) => void] {
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  return [notice, setNotice];
}

function LinksBody({ jwt, chat, notes, query, menu, onMenuClosed }: Omit<Props, 'onClose'> & { notes: LinkNotes; query: string; menu: boolean; onMenuClosed: () => void }) {
  const wide = useWideScreen();
  const [picked, setPicked] = useState<CategoryFilter>('all');
  const [order, setOrder] = useState<LinkOrder>('newest');
  const [moving, setMoving] = useState<LinkNoteItem | null>(null);
  const [notice, setNotice] = useNotice();
  const player = useLinkPlayer();
  const chips = useMemo(() => linkPageChips(buildCategoryView(notes.items, notes.categories, { query: '' })), [notes]);
  const only = validFilter(picked, chips);
  const groups = useMemo(() => linkGroupsOf(orderView(buildCategoryView(notes.items, notes.categories, { query, only }), order), { only, query }), [notes, query, only, order]);
  const actions: LinkActions = { onOpen: (item) => player.open(item.link.url), onMore: setMoving };
  const picker = { chips, only, onOnly: setPicked };
  const line = savedLinksLine(notes.items.length, chat);
  return (
    <>
      <div className="flex min-h-0 flex-1">
        {wide ? <CategoryColumn {...picker} /> : null}
        <div data-testid="lista-de-enlaces" className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <LinksTitle line={line}>{wide ? <OrderSelect order={order} onOrder={setOrder} /> : null}</LinksTitle>
          {wide ? null : <LinkChips {...picker} />}
          {groups.length ? <LinkGroups groups={groups} wide={wide} actions={actions} onSeeAll={setPicked} /> : <p data-testid="enlaces-sin-resultados" className="mt-10 px-8 text-center text-[14px] text-on-surface-variant">{query.trim() ? `Ningún enlace coincide con «${query.trim()}».` : 'No hay enlaces aquí.'}</p>}
        </div>
      </div>
      {moving ? <MoveLinkSheet jwt={jwt} chatId={chat.id} item={moving} notes={notes} onClose={() => setMoving(null)} onSaid={setNotice} /> : null}
      {menu ? <CategoryMenu jwt={jwt} chatId={chat.id} notes={notes} onClose={onMenuClosed} onMerged={setPicked} /> : null}
      {notice ? <p role="status" className="pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full bg-on-surface px-4 py-2 text-sm font-semibold text-background shadow-lg">{notice}</p> : null}
      {player.overlay}
    </>
  );
}

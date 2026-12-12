import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { albumFilesOf, appendSharedPage, clasificarMedias, sharedLinks, type ChatSharedTab, type MediaLibraryItem, type ViewableFile } from '@lilachat/shared';
import type { BaseLocal } from '../../local/baseLocal';
import { chatShared } from '../../spaces/spacesApi';

type TabPages = { items: MediaLibraryItem[] | null; hasMore: boolean };
type Counts = Record<ChatSharedTab, number>;
export type SharedTile = { seq: number; fileIndex?: number; kind?: string; media?: { url?: string; thumbUrl?: string; mime?: string; fileName?: string } };
export type SharedSection = { medias: SharedTile[]; docs: SharedTile[]; links: { seq: number; url: string }[] };

const NO_PAGES: Record<ChatSharedTab, TabPages> = { media: { items: null, hasMore: false }, docs: { items: null, hasMore: false }, links: { items: null, hasMore: false } };

/** The pages of each tab, from the server: the first on opening it, the next ones near the bottom. */
function useServerPages(jwt: string, chatId: string) {
  const [pages, setPages] = useState(NO_PAGES);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState('');
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const asking = useRef(new Set<ChatSharedTab>());
  useEffect(() => {
    setPages(NO_PAGES);
  }, [chatId]);
  const load = useCallback(async (tab: ChatSharedTab, more: boolean) => {
    const shown = pagesRef.current[tab];
    if (asking.current.has(tab) || (more && !shown.hasMore)) return;
    asking.current.add(tab);
    const response = await chatShared(jwt, chatId, { tab, before: more ? shown.items?.at(-1)?.at : undefined });
    asking.current.delete(tab);
    if (!response.ok) return setError(response.message || 'No se pudo traer lo compartido.');
    setError('');
    if (response.data.counts) setCounts(response.data.counts);
    setPages((previous) => ({ ...previous, [tab]: { items: more ? appendSharedPage(previous[tab].items ?? [], response.data.items) : response.data.items, hasMore: response.data.hasMore } }));
  }, [jwt, chatId]);
  return { pages, counts, error, load };
}

/** A secret chat: the server cannot see its files, so this browser's copy. */
function useLocalSection(base: BaseLocal | null, chatId: string, enabled: boolean): SharedSection {
  const messages = useLiveQuery(async () => (enabled && base ? base.mensajes.where('chatId').equals(chatId).toArray() : []), [base, chatId, enabled], []);
  return useMemo(() => {
    const sorted = clasificarMedias(messages.filter((one) => !one.deletedAt));
    return { medias: [...sorted.medias].reverse(), docs: [...sorted.docs].reverse(), links: [...sorted.links].reverse() };
  }, [messages]);
}

/**
 * «Compartido en el chat» (José 12/12): every photo, video, document and link of the chat, like
 * WhatsApp and Telegram — not only what this browser had downloaded. Same server as the APK.
 */
export function useChatShared(params: { jwt: string; chatId: string; secret: boolean; base: BaseLocal | null }) {
  const [tab, setTab] = useState<ChatSharedTab>('media');
  const server = useServerPages(params.jwt, params.chatId);
  const { load, pages } = server;
  const fromServer = !params.secret;
  useEffect(() => {
    if (fromServer) void load(tab, false);
  }, [fromServer, tab, load]);
  const local = useLocalSection(params.base, params.chatId, !fromServer);
  const section: SharedSection = fromServer ? { medias: pages.media.items ?? [], docs: pages.docs.items ?? [], links: sharedLinks(pages.links.items ?? []) } : local;
  const counts: Counts = fromServer && server.counts ? server.counts : { media: section.medias.length, docs: section.docs.length, links: section.links.length };
  const albumFiles = useMemo<ViewableFile[]>(() => albumFilesOf(pages.media.items ?? []), [pages.media.items]);
  const loadMore = useCallback(() => fromServer && void load(tab, true), [fromServer, load, tab]);
  return { tab, setTab, section, counts, albumFiles, loading: fromServer && pages[tab].items === null, hasMore: fromServer && pages[tab].hasMore, error: server.error, loadMore };
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { albumFilesOf, clasificarMedias, isAlbumItem, type ChatSharedTab, type MediaLibraryItem, type ViewableFile } from '@lilachat/shared';
import { chatShared } from '../spaces/spacesApi';
import type { ServerMessage } from './socketClient';
import { appendSharedPage, isNearEnd, sharedItemAsMessage, sharedLinks, type SharedMessage } from '@lilachat/shared';

type TabPages = { items: MediaLibraryItem[] | null; hasMore: boolean };
type Counts = Record<ChatSharedTab, number>;
type SharedTile = { seq: number; fileIndex?: number; media?: { url?: string; thumbUrl?: string; mime?: string; fileName?: string } };
export type SharedSection = { medias: SharedTile[]; docs: SharedTile[]; links: { seq: number; url: string }[] };

const NO_PAGES: Record<ChatSharedTab, TabPages> = { media: { items: null, hasMore: false }, docs: { items: null, hasMore: false }, links: { items: null, hasMore: false } };

/** The pages of each tab, asked to the server: the first on opening it, the next ones near the bottom. */
function useServerPages(jwt: string, chatId: string) {
  const [pages, setPages] = useState(NO_PAGES);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState('');
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const asking = useRef(new Set<ChatSharedTab>());
  const load = useCallback(async (tab: ChatSharedTab, more: boolean) => {
    const shown = pagesRef.current[tab];
    if (asking.current.has(tab) || (more && !shown.hasMore)) return;
    asking.current.add(tab);
    const response = await chatShared(jwt, chatId, { tab, before: more ? shown.items?.at(-1)?.at : undefined });
    asking.current.delete(tab);
    if (!response.ok) return setError(response.message ?? 'No se pudo traer lo compartido.');
    setError('');
    if (response.data.counts) setCounts(response.data.counts);
    setPages((previous) => ({ ...previous, [tab]: { items: more ? appendSharedPage(previous[tab].items ?? [], response.data.items) : response.data.items, hasMore: response.data.hasMore } }));
  }, [jwt, chatId]);
  return { pages, counts, error, load };
}

/**
 * «Compartido en el chat» (José 12/12): every photo, video, document and link of the chat, like
 * WhatsApp and Telegram, not only what the conversation had loaded. A secret chat keeps the
 * phone's copy: the server cannot see its files.
 */
export function useChatShared(params: { jwt: string; chatId: string; secret: boolean; visible: boolean; messages: readonly ServerMessage[] }) {
  const [tab, setTab] = useState<ChatSharedTab>('media');
  const server = useServerPages(params.jwt, params.chatId);
  const { load } = server;
  const fromServer = !params.secret;
  useEffect(() => {
    if (params.visible && fromServer) void load(tab, false);
  }, [params.visible, fromServer, tab, load]);

  const local = useMemo(() => {
    const sorted = clasificarMedias(params.messages.filter((one) => !one.deletedAt));
    return { medias: [...sorted.medias].reverse(), docs: [...sorted.docs].reverse(), links: [...sorted.links].reverse() };
  }, [params.messages]);
  const { pages } = server;
  const section: SharedSection = fromServer ? { medias: pages.media.items ?? [], docs: pages.docs.items ?? [], links: sharedLinks(pages.links.items ?? []) } : local;
  const counts: Counts = fromServer && server.counts ? server.counts : { media: section.medias.length, docs: section.docs.length, links: section.links.length };
  /** What the viewer may swipe through: the tab's photos, videos and documents, loaded or not in the chat. */
  const viewable = useMemo<SharedMessage[]>(() => [...(pages.media.items ?? []), ...(pages.docs.items ?? [])].filter((one) => !isAlbumItem(one)).map(sharedItemAsMessage), [pages.media.items, pages.docs.items]);
  /** An app album's photos and videos (Inframaq in #planta): they open in the file viewer, among each other. */
  const albumFiles = useMemo<ViewableFile[]>(() => albumFilesOf(pages.media.items ?? []), [pages.media.items]);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
    if (fromServer && isNearEnd({ offsetY: contentOffset.y, viewHeight: layoutMeasurement.height, contentHeight: contentSize.height })) void load(tab, true);
  }, [fromServer, load, tab]);
  return { tab, setTab, section, counts, loading: fromServer && pages[tab].items === null, error: server.error, viewable: fromServer ? viewable : undefined, albumFiles, onScroll };
}

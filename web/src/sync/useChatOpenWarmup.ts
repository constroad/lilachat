import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import type { Socket } from 'socket.io-client';
import { ignoreClosedBase, type BaseLocal } from '../local/baseLocal';
import { localLastSeqs } from '../local/mensajesLocales';
import { newestPageOnce, registerChatWarmer } from '../chat/chatWarmup';
import { fetchChatDetail, hasCachedDetail } from '../chat/useDetalleDelChat';
import { getCurrentSpaceId } from '../spaces/currentSpace';
import { pedirSincronizacion } from './envioPorSocket';
import { sincronizar } from './sincronizar';
import { chatsToPrefetch, chatsToWarmDetail } from './prefetchBehind';
import type { ChatSummary } from '../chat/types';

/** The list settles (a burst of messages, presence) before it is compared with the local base. */
const PREFETCH_DEBOUNCE_MS = 600;

type Params = {
  base: BaseLocal | null;
  jwt: string;
  socket: MutableRefObject<Socket | null>;
  connected: boolean;
  /** The personal list and the open space's: everything a click can open. */
  chats: readonly ChatSummary[];
  traerPagina: (chatId: string) => Promise<unknown>;
};

/**
 * A chat opens complete (José 12/12): while the list shows, the newest
 * messages of the chats behind come into the local base in ONE `sync.pull`,
 * the members of the unread chats are fetched, and a row pointed at or
 * pressed starts its newest page and its members.
 */
export function useChatOpenWarmup(params: Params): void {
  useRowWarmer(params);
  usePrefetchBehind(params);
}

function useRowWarmer({ base, jwt, traerPagina }: Params): void {
  useEffect(() => {
    if (!base || !jwt) return undefined;
    return registerChatWarmer((chat) => {
      if (chat.encrypted) return;
      const viewing = getCurrentSpaceId();
      if (!hasCachedDetail(chat.id, viewing)) void fetchChatDetail(chat.id, viewing, jwt, base);
      void localLastSeqs(base, [chat.id])
        .then((local) => {
          if ((local[chat.id] ?? 0) < chat.lastSeq) void newestPageOnce(chat.id, () => traerPagina(chat.id));
        })
        .catch(ignoreClosedBase);
    });
  }, [base, jwt, traerPagina]);
}

function usePrefetchBehind({ base, jwt, socket, connected, chats }: Params): void {
  /** Up to which `lastSeq` each chat was already asked: the same gap is never asked twice. */
  const requested = useRef<Record<string, number>>({});
  const detailAsked = useRef(new Set<string>());
  const latest = useRef(chats);
  latest.current = chats;
  // Presence and typing rebuild the array; only a new message or unread count matters here.
  const listKey = useMemo(() => chats.map((chat) => `${chat.id}:${chat.lastSeq}:${chat.unread}`).join('|'), [chats]);
  useEffect(() => {
    if (!base || !connected || !listKey) return undefined;
    const timer = setTimeout(() => {
      void prefetchBehind({ base, jwt, socket, chats: latest.current, requested: requested.current, detailAsked: detailAsked.current }).catch(ignoreClosedBase);
    }, PREFETCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [base, jwt, socket, connected, listKey]);
}

async function prefetchBehind(params: { base: BaseLocal; jwt: string; socket: MutableRefObject<Socket | null>; chats: readonly ChatSummary[]; requested: Record<string, number>; detailAsked: Set<string> }): Promise<void> {
  const { base, chats, requested } = params;
  warmUnreadDetails(params);
  const local = await localLastSeqs(base, chats.map((chat) => chat.id));
  const cursors = chatsToPrefetch({ chats, localLastSeqs: local, requested });
  for (const chat of chats) if (chat.id in cursors) requested[chat.id] = chat.lastSeq;
  if (Object.keys(cursors).length === 0) return;
  const done = await sincronizar({ base, cursores: cursors, pedir: (asked) => pedirSincronizacion(params.socket.current, asked) });
  // No answer (socket down): those chats may be asked again on the next change.
  if (!done) for (const chatId of Object.keys(cursors)) delete requested[chatId];
}

/** The members of the unread chats, once per chat in this page. */
function warmUnreadDetails(params: { base: BaseLocal; jwt: string; chats: readonly ChatSummary[]; detailAsked: Set<string> }): void {
  if (!params.jwt) return;
  const viewing = getCurrentSpaceId();
  const ids = chatsToWarmDetail({ chats: params.chats, isCached: (chatId) => hasCachedDetail(chatId, viewing) || params.detailAsked.has(`${chatId}@${viewing ?? ''}`) });
  for (const chatId of ids) {
    params.detailAsked.add(`${chatId}@${viewing ?? ''}`);
    void fetchChatDetail(chatId, viewing, params.jwt, params.base);
  }
}

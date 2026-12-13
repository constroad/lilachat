import { useEffect, useRef } from 'react';
import type { ChatSummary } from '../api/client';
import type { ChatMessage } from './useChat';
import { getSocket } from './socketClient';
import { guardarMensajes, precargarChat, ultimoSeqGuardado } from './mensajesGuardados';
import { warmChatDetail } from './useGrupo';
import { prefetchCandidates, prefetchCursors, prefetchKey } from './prefetchPlan';

/**
 * The unread of the listed chats, brought onto the phone BEFORE they are opened
 * (José 12/12, recording against WhatsApp and Telegram). A channel opened from
 * the disk at the last read message, the unread arrived ~250 ms later by
 * `sync.pull` and the list moved to the divider in front of him. WhatsApp keeps
 * the messages on the phone; this does the same for the chats with unread.
 */

/** Quiet time after the list changes: a burst of messages makes one pull. */
const PREFETCH_DEBOUNCE_MS = 400;
/** The same wait as the other socket requests (`pedidosDeMensaje`). */
const PULL_WAIT_MS = 8000;

function pull(cursors: Record<string, number>): Promise<{ chatId: string; messages: ChatMessage[] }[]> {
  return new Promise((resolve) => {
    const socket = getSocket();
    if (!socket?.connected) return resolve([]);
    socket.timeout(PULL_WAIT_MS).emit('sync.pull', { cursors }, (error: unknown, response: unknown) => {
      const payload = (response ?? {}) as { ok?: boolean; batches?: { chatId: string; messages: ChatMessage[] }[] };
      resolve(!error && payload.ok && Array.isArray(payload.batches) ? payload.batches : []);
    });
  });
}

async function prefetchOnce(chats: readonly ChatSummary[], openChatId: string | null, jwt: string): Promise<void> {
  const ids = prefetchCandidates(chats, openChatId);
  const listed = chats.filter((chat) => ids.includes(chat.id));
  for (const chat of listed) if (chat.kind === 'group') warmChatDetail(chat.id, jwt);
  const stored = new Map(await Promise.all(ids.map(async (id) => [id, await ultimoSeqGuardado(id)] as const)));
  const cursors = prefetchCursors(listed, stored);
  if (Object.keys(cursors).length === 0) return;
  for (const batch of await pull(cursors)) await guardarMensajes(batch.chatId, batch.messages);
}

/** The session's token, as the lists last saw it: a row's press-in warms the chat without carrying it. */
let listJwt: string | null = null;

/** On touching a row, ~100 ms before the tap: its messages from the disk and its member detail. */
export function warmBeforeOpen(chatId: string): void {
  precargarChat(chatId);
  if (listJwt) warmChatDetail(chatId, listJwt);
}

let inFlight: Promise<void> | null = null;
/** A call that came while pulling: run once more with the newest list, never in parallel. */
let queued: { chats: readonly ChatSummary[]; openChatId: string | null; jwt: string } | null = null;

/** Brings the missing unread of the listed chats to the disk (and to the memory of chats opened before). */
export function prefetchUnread(chats: readonly ChatSummary[], openChatId: string | null, jwt: string): Promise<void> {
  if (inFlight) {
    queued = { chats, openChatId, jwt };
    return inFlight;
  }
  inFlight = prefetchOnce(chats, openChatId, jwt)
    .catch((error: unknown) => console.warn('[prefetch] unread not brought:', error instanceof Error ? error.message : error))
    .finally(() => {
      inFlight = null;
      const next = queued;
      queued = null;
      if (next) void prefetchUnread(next.chats, next.openChatId, next.jwt);
    });
  return inFlight;
}

/** Runs `prefetchUnread` when a listed chat with unread gets a new message (debounced). */
export function usePrefetchUnread(chats: readonly ChatSummary[] | null, openChatId: string | null, jwt: string): void {
  const latest = useRef({ chats, openChatId, jwt });
  latest.current = { chats, openChatId, jwt };
  listJwt = jwt;
  const key = chats ? prefetchKey(chats, openChatId) : '';
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => {
      const { chats: now, openChatId: open, jwt: token } = latest.current;
      if (now) void prefetchUnread(now, open, token);
    }, PREFETCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key]);
}

import { useSyncExternalStore } from 'react';
import { stickerLinkSourceOf, STICKER_LINK_PROGRESS_EVENT, type StickerLinkFrame, type StickerLinkJobView, type LinkTrim } from '@lilachat/shared';
import { getSocket } from '../socketClient';
import { openLinkClipInEditor } from './chatGifEditor';
import { cancelStickerLink, cutStickerLinkClip, readStickerLink, startStickerLink } from './stickersApi';
import { IDLE, linkFlowReducer, type LinkFlowEvent, type LinkFlowState } from './stickerLinkFlow';

/**
 * The one sticker-from-a-link in flight (José 06/12), over any screen like the
 * GIF editor: `StickerLinkHost` draws it. Progress comes by the socket; only
 * when the socket is down, a GET every 3 s while preparing (the job lasts
 * 90 s at most, so the poll ends by itself).
 */
const FALLBACK_POLL_MS = 3_000;
/** A bit over the server's 90 s budget: after it, the job has ended one way or another. */
const POLL_GIVE_UP_MS = 100_000;

let state: LinkFlowState = IDLE;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));
let stopWatching: (() => void) | null = null;

function dispatch(event: LinkFlowEvent): void {
  const next = linkFlowReducer(state, event);
  if (next === state) return;
  state = next;
  if (state.kind !== 'preparing') stopWatching?.();
  listeners.forEach((listener) => listener());
}

/** Follows the job: the socket's news, and a slow GET only while the socket is down. */
function watch(jwt: string, jobId: string): void {
  stopWatching?.();
  const socket = getSocket();
  const onNews = (frame: { job?: StickerLinkJobView }) => {
    if (frame.job?.id === jobId) dispatch({ type: 'job', job: frame.job });
  };
  socket?.on(STICKER_LINK_PROGRESS_EVENT, onNews);
  // News sent between the 202 and this listener would be lost: one read catches up.
  void readStickerLink(jwt, jobId).then((answer) => answer.ok && dispatch({ type: 'job', job: answer.data.job }));
  const startedAt = Date.now();
  const poll = setInterval(() => {
    if (Date.now() - startedAt > POLL_GIVE_UP_MS) return void clearInterval(poll);
    if (getSocket()?.connected) return;
    void readStickerLink(jwt, jobId).then((answer) => answer.ok && dispatch({ type: 'job', job: answer.data.job }));
  }, FALLBACK_POLL_MS);
  stopWatching = () => {
    socket?.off(STICKER_LINK_PROGRESS_EVENT, onNews);
    clearInterval(poll);
    stopWatching = null;
  };
}

/** «Hacer sticker» on a pasted link or in the video player. Nothing happens for a link the server would not fetch. */
export async function openStickerLink(params: { jwt: string; chatId: string; url: string }): Promise<void> {
  const source = stickerLinkSourceOf(params.url);
  if (!source) return;
  const previous = state.kind === 'preparing' || state.kind === 'trimming' ? state : null;
  if (previous?.job && previous.ask.source.url !== source.url) void cancelStickerLink(previous.ask.jwt, previous.job.id);
  dispatch({ type: 'open', ask: { jwt: params.jwt, chatId: params.chatId, source } });
  const started = await startStickerLink(params.jwt, source.url);
  if (!started.ok) return dispatch({ type: 'refused', message: started.reason });
  dispatch({ type: 'job', job: started.data.job });
  if (state.kind === 'preparing') watch(params.jwt, started.data.job.id);
}

/** «Cancelar»: the job stops on the server too. */
export function cancelStickerLinkFlow(): void {
  if ((state.kind === 'preparing' || state.kind === 'failed') && state.job) void cancelStickerLink(state.ask.jwt, state.job.id);
  dispatch({ type: 'close' });
}

/** Back on «Preparando»: the sheet goes, the job goes on. */
export const hideStickerLinkSheet = (): void => dispatch({ type: 'hide' });

/** Back on «Recortar»: it is left (the preview stays cached on the server for a while). */
export const closeStickerLinkFlow = (): void => dispatch({ type: 'close' });

/** «Siguiente»: the server cuts the clip, it comes to the phone and the sticker editor opens with it. Null when it did. */
export async function cutAndOpenEditor(trim: LinkTrim, frame: StickerLinkFrame, cropX: number): Promise<string | null> {
  if (state.kind !== 'trimming') return 'Pega el enlace de nuevo.';
  const { ask, job } = state;
  const cut = await cutStickerLinkClip(ask.jwt, job.id, { ...trim, frame, cropX });
  if (!cut.ok) return cut.reason;
  const name = `sticker-enlace-${job.id}-${trim.startMs}-${trim.endMs}-${frame}.mp4`;
  const refusal = await openLinkClipInEditor({ jwt: ask.jwt, chatId: ask.chatId, url: cut.data.url, durationMs: cut.data.durationMs, name });
  if (!refusal) dispatch({ type: 'close' });
  return refusal;
}

export const useStickerLinkFlow = (): LinkFlowState => useSyncExternalStore(subscribe, () => state);

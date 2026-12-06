import type { MessageTarget } from '@lilachat/shared';
import { isPending, type Row } from './rowKinds';
import type { ChatMessage } from './useChat';

/** The row of a reply in the thread as it is NOW: a scroll that runs later never trusts an index it kept. */
export function replyRowOf(rows: readonly { seq?: number; pending?: boolean }[], seq: number | undefined): number {
  if (seq === undefined) return -1;
  return rows.findIndex((row) => row.pending !== true && row.seq === seq);
}

/** What the thread's photo viewer swipes through: the root, then the replies already sent (a pending one has no seq). */
export function threadPhotoMessages<Sent extends { seq: number; pending?: false }, Pending extends { pending: true }>(root: Sent | null, replies: readonly (Sent | Pending)[]): Sent[] {
  const sent = replies.filter((reply): reply is Sent => reply.pending !== true);
  return root ? [root, ...sent] : sent;
}

/** A reply with something to see or play: a photo, video, voice note or file (a sticker keeps its own drawing). */
export function isThreadMediaReply(row: Row): row is ChatMessage {
  return !isPending(row) && Boolean(row.media) && !row.deletedAt && row.kind !== 'sticker';
}

/** What a bot reply draws instead of its `body` summary: its card or its album. */
export type ThreadBotContent = { kind: 'card'; card: NonNullable<ChatMessage['card']> } | { kind: 'album'; files: NonNullable<ChatMessage['files']> };

/**
 * A bot's card or album in a thread (José 28/11: «Avance del pedido» and «4 fotos y 1 video» read as text after
 * 3d0af72a drew space threads as bubbles). Its `body` is only the summary for the list and the notices.
 */
export function threadBotContentOf(row: Row): ThreadBotContent | null {
  if (isPending(row) || row.deletedAt) return null;
  if (row.card) return { kind: 'card', card: row.card };
  if (row.files?.length) return { kind: 'album', files: row.files };
  return null;
}

/** Where a photo, video or file attached in a thread goes (José 06/12): the thread, and the chat only if asked. */
export function threadUploadTarget(root: number, alsoInChat: boolean): MessageTarget {
  return alsoInChat ? { hiloDe: root, enElChat: true } : { hiloDe: root };
}

/**
 * What the open thread draws as «on its way»: its pending texts and its files in the upload queue (José 06/12),
 * minus what the server already confirmed (the echo can arrive before the queue lets go of the file).
 */
export function pendingOfThread<Pending extends { clientKey: string; hiloDe?: number }>(rows: readonly Pending[], root: number | null, confirmed: ReadonlySet<string>): Pending[] {
  if (root === null) return [];
  return rows.filter((row) => row.hiloDe === root && !confirmed.has(row.clientKey));
}

/**
 * A thread reply the server refused for good (José 06/12: the mark showed and a tap offered nothing): its key and
 * reason, for the chat's own «No se envió» choice (`useMensajeFallido`). Anything else: null.
 */
export function failedReplyOf(row: { clientKey: string; pending?: boolean; fallo?: string }): { clientKey: string; reason: string } | null {
  return row.pending === true && row.fallo ? { clientKey: row.clientKey, reason: row.fallo } : null;
}

/** The chat's «Pegar la imagen copiada» in a thread (José 06/12): only in the reply field of an open thread, never while editing. */
export function threadCanPaste(state: { focused: boolean; editing: boolean; open: boolean }): boolean {
  return state.open && state.focused && !state.editing;
}

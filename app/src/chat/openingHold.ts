/** The longest a chat stays hidden waiting for what it knows is coming. Never the network beyond this. */
export const OPENING_HOLD_MS = 1200;

export type OpeningState = {
  /** The member detail is here (names, faces, the app label above a bot's card). */
  detailReady: boolean;
  /** Unread when it was opened, and up to where I had read. */
  unread: number;
  readSeq?: number;
  /** The newest message on the phone, and the chat's last seq when it was opened. */
  newestSeq: number;
  lastSeqAtOpen?: number;
  elapsedMs: number;
  /** The server's last page answered: read messages the phone lacked land above the divider (José 13/12). */
  serverPageReady?: boolean;
  /** No network: nothing that is missing can arrive, so nothing is waited for (José 12/12). */
  offline?: boolean;
};

/**
 * Whether the conversation stays hidden a moment longer (José 12/12, recording
 * against WhatsApp): it showed at the last read message, then moved to the
 * unread when they arrived, then every card grew when the member detail came.
 * It waits for both, with a cap. Pure.
 */
export function holdOpening(state: OpeningState): boolean {
  if (state.offline || state.elapsedMs >= OPENING_HOLD_MS) return false;
  if (!state.detailReady) return true;
  if (state.unread > 0 && state.serverPageReady === false) return true;
  const knowsMissingUnread = state.unread > 0 && typeof state.readSeq === 'number' && typeof state.lastSeqAtOpen === 'number';
  return knowsMissingUnread && state.newestSeq < (state.lastSeqAtOpen ?? 0);
}

/**
 * Whether an opening thread may show: once the server answered with its
 * replies, without network, or past the cap (José 12/12: it showed the replies
 * on the phone, then the server's arrived and it jumped to the end). Pure.
 */
export function threadMayShow(repliesReady: boolean, elapsedMs: number, offline = false): boolean {
  return repliesReady || offline || elapsedMs >= OPENING_HOLD_MS;
}

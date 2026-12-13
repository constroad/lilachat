import { useEffect, useState } from 'react';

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
};

/**
 * Whether the conversation stays hidden a moment longer (José 12/12, recording
 * against WhatsApp): it showed at the last read message, then moved to the
 * unread when they arrived, then every card grew when the member detail came.
 * It waits for both, with a cap. Pure.
 */
export function holdOpening(state: OpeningState): boolean {
  if (state.elapsedMs >= OPENING_HOLD_MS) return false;
  if (!state.detailReady) return true;
  const knowsMissingUnread = state.unread > 0 && typeof state.readSeq === 'number' && typeof state.lastSeqAtOpen === 'number';
  return knowsMissingUnread && state.newestSeq < (state.lastSeqAtOpen ?? 0);
}

/** `holdOpening` over the time since this chat opened. */
export function useOpeningHold(state: Omit<OpeningState, 'elapsedMs'>): boolean {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setExpired(true), OPENING_HOLD_MS);
    return () => clearTimeout(timer);
  }, []);
  return holdOpening({ ...state, elapsedMs: expired ? OPENING_HOLD_MS : 0 });
}

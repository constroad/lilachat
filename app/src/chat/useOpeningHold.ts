import { useEffect, useMemo, useState } from 'react';
import { useNetworkState } from 'expo-network';
import { gapBeforeDivider, holdOpening, OPENING_HOLD_MS, type OpeningState } from './openingHold';

type HoldInput = Omit<OpeningState, 'elapsedMs' | 'offline' | 'newestSeq' | 'gapBeforeDivider'> & {
  /** The chat's messages on screen, oldest first: the newest seq and the holes near the divider come from them. */
  messages: readonly { seq: number }[];
};

/** `holdOpening` over the time since this chat opened. */
export function useOpeningHold({ messages, ...state }: HoldInput): boolean {
  const [expired, setExpired] = useState(false);
  const offline = useIsOffline();
  useEffect(() => {
    const timer = setTimeout(() => setExpired(true), OPENING_HOLD_MS);
    return () => clearTimeout(timer);
  }, []);
  // Only while it can still hold: after the reveal the answer no longer matters.
  const settled = expired || offline;
  const hasGap = useMemo(
    () => !settled && state.unread > 0 && gapBeforeDivider(messages.map((message) => message.seq), state.readSeq, state.lastSeqAtOpen),
    [settled, messages, state.unread, state.readSeq, state.lastSeqAtOpen]
  );
  const newestSeq = messages.at(-1)?.seq ?? 0;
  return holdOpening({ ...state, newestSeq, gapBeforeDivider: hasGap, offline, elapsedMs: expired ? OPENING_HOLD_MS : 0 });
}

/** True only when the phone says there is no network; unknown counts as online. */
export function useIsOffline(): boolean {
  return useNetworkState().isConnected === false;
}

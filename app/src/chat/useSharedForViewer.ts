import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { withSharedMessages, type SharedMessage } from '@lilachat/shared';

/**
 * A photo or document of «Compartido en el chat» that the conversation had not loaded (José 12/12):
 * it joins the viewer's list, and opens once that list has it.
 */
export function useSharedForViewer<T extends { seq: number }>(loaded: readonly T[], open: RefObject<(seq: number) => void>) {
  const [state, setState] = useState<{ shared: readonly SharedMessage[]; pending: number | null }>({ shared: [], pending: null });
  const messages = useMemo(() => withSharedMessages(loaded, state.shared), [loaded, state.shared]);
  const sharedRef = useRef(state.shared);
  sharedRef.current = state.shared;
  useEffect(() => {
    if (state.pending === null) return;
    const seq = state.pending;
    setState((now) => ({ ...now, pending: null }));
    open.current?.(seq);
  }, [state.pending, open]);
  const show = useCallback((seq: number, shared: readonly SharedMessage[]) => setState({ shared, pending: seq }), []);
  const find = useCallback((seq: number) => sharedRef.current.find((one) => one.seq === seq), []);
  return { messages, show, find };
}

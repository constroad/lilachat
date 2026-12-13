import { useCallback, useEffect, useState, type RefObject } from 'react';

/**
 * Opening a chat shows it ONCE, already complete (José 12/12, APK recording):
 * the newest messages and the members arrived after the first paint and the
 * conversation moved twice. It stays hidden (the wallpaper shows) while they
 * are on their way, never longer than this.
 */
export const REVEAL_CAP_MS = 1200;

/** The newest confirmed message on screen; 0 while the local base is being read. */
export function loadedLastSeqOf(messages: readonly { seq: number; estado?: string }[] | null): number {
  if (!messages) return 0;
  return messages.reduce((max, message) => (message.estado ? max : Math.max(max, message.seq)), 0);
}

/** The list knows of newer messages than the ones loaded, and the open page did not answer yet. */
export function waitsForNewest(params: { chatLastSeq: number; loadedLastSeq: number; pageSettled: boolean }): boolean {
  return !params.pageSettled && params.chatLastSeq > params.loadedLastSeq;
}

/** Hidden only before the first show, before the cap, and while something is still missing. */
export function holdsReveal(params: { shown: boolean; capReached: boolean; waitingMessages: boolean; waitingDetail: boolean }): boolean {
  if (params.shown || params.capReached) return false;
  return params.waitingMessages || params.waitingDetail;
}

/**
 * Whether the conversation of `chatId` is still held. Once shown it stays
 * shown for that chat (a message arriving later never hides it again).
 */
export function useRevealHold(chatId: string, missing: { messages: boolean; detail: boolean }): boolean {
  const [shownFor, setShownFor] = useState<string | null>(null);
  const [capFor, setCapFor] = useState<string | null>(null);
  const held = holdsReveal({ shown: shownFor === chatId, capReached: capFor === chatId, waitingMessages: missing.messages, waitingDetail: missing.detail });
  useEffect(() => {
    if (!held && shownFor !== chatId) setShownFor(chatId);
  }, [held, shownFor, chatId]);
  useEffect(() => {
    const cap = setTimeout(() => setCapFor(chatId), REVEAL_CAP_MS);
    return () => clearTimeout(cap);
  }, [chatId]);
  return held;
}

/**
 * Whether the open page of the selected chat already answered. Selecting a
 * chat (again) starts unanswered, so closing and reopening holds again.
 */
export function useOpenPageSettled(selectedId: string | null): [boolean, (chatId: string) => void] {
  const [state, setState] = useState<{ chatId: string | null; settled: boolean }>({ chatId: selectedId, settled: false });
  // Reset during render: no frame where the new chat reads the previous answer.
  if (state.chatId !== selectedId) setState({ chatId: selectedId, settled: false });
  const markSettled = useCallback((chatId: string) => setState((previous) => (previous.chatId === chatId ? { chatId, settled: true } : previous)), []);
  return [state.chatId === selectedId && state.settled, markSettled];
}

/** Frames in a row with the same content height before the list shows. */
export const SETTLE_FRAMES = 2;
/** Never hidden longer than this for its own layout. */
export const SETTLE_CAP_MS = 400;

/**
 * Whether the list finished laying itself out (José 12/12, measured on the web:
 * a cached chat showed 198 px above the end and dropped to it one frame later,
 * when the rest of the rows were drawn). Pure.
 */
export function layoutSettled(params: { stableFrames: number; elapsedMs: number }): boolean {
  return params.stableFrames >= SETTLE_FRAMES || params.elapsedMs >= SETTLE_CAP_MS;
}

/** After the hold, the list stays invisible until its height stops changing; then it shows once. */
export function useShowWhenSettled(list: RefObject<HTMLElement | null>, held: boolean): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (held || settled) return;
    const startedAt = performance.now();
    let lastHeight = -1;
    let stableFrames = 0;
    let frame = 0;
    const check = () => {
      const height = list.current?.scrollHeight ?? 0;
      stableFrames = height === lastHeight ? stableFrames + 1 : 0;
      lastHeight = height;
      if (layoutSettled({ stableFrames, elapsedMs: performance.now() - startedAt })) return setSettled(true);
      frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [held, settled, list]);
  return settled;
}

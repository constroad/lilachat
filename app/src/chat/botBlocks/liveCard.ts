import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { liveEntries, livePartKey, liveStep, type LiveMemo } from '@lilachat/shared';

/** The conversation's card a block belongs to (`liveCardKey`): a value that changes on screen moves (José 17/12). */
export const LiveCardKey = createContext<string | null>(null);
/** Which block of that card; null in a detail sheet. */
export const LiveBlockIndex = createContext<number | null>(null);

/**
 * Where this value's motion starts, or null. The memory is the cell's own: a recycled cell showing another card, or one
 * that mounts (opening, history, scroll), shows the value as it is. Computed in render and kept after commit, so a
 * render React runs twice reads the same memory. The web twin is `web/src/chat/botBlocks/liveCard.ts`.
 */
export function useLiveFrom(part: string, value: number): number | null {
  const key = livePartKey(useContext(LiveCardKey), useContext(LiveBlockIndex), part);
  const memo = useRef<LiveMemo>(null);
  const step = liveStep(memo.current, key, value);
  useLayoutEffect(() => {
    memo.current = step.memo;
  });
  return step.from;
}

/** The card's key for its entry (`liveEntryKey`): the conversation's message, or the answer only for me. */
export const LiveEntryKey = createContext<string | null>(null);

/**
 * Whether this part fills on its card's first appearance, and after how long (José 18/12): `delay` in ms, or null when
 * it shows as it is (seen before, in a detail sheet, or too many filling). `key` changes when a recycled cell shows
 * another card. Asked once per key, in render, so the first frame already draws it empty.
 */
export function useLiveEntry(part: string): { key: string | null; delay: number | null } {
  const key = livePartKey(useContext(LiveEntryKey), useContext(LiveBlockIndex), part);
  const memo = useRef<{ key: string | null; delay: number | null } | null>(null);
  if (memo.current === null || memo.current.key !== key) memo.current = { key, delay: liveEntries.claim(key, Date.now()) };
  return memo.current;
}

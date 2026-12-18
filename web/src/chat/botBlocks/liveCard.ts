import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { liveEntries, livePartKey, liveStep, type LiveMemo } from '@lilachat/shared';

/** Which conversation card (`liveCardKey`) and which of its blocks a value lives in; null where nothing moves. */
export const LiveCardKey = createContext<string | null>(null);
export const LiveBlockIndex = createContext<number | null>(null);

/** Where the motion of a value that changed on screen starts, else null (`liveStep`); twin of the APK's `liveCard.ts`. */
export function useLiveFrom(part: string, value: number): number | null {
  const memo = useRef<LiveMemo>(null);
  const step = liveStep(memo.current, livePartKey(useContext(LiveCardKey), useContext(LiveBlockIndex), part), value);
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

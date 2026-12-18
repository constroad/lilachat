import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { livePartKey, liveStep, type LiveMemo } from '@lilachat/shared';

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

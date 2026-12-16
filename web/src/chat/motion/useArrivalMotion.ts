import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { claimLaunch, flyTo, glideUp } from './sendFlight';

type ArrivalMotion = {
  list: RefObject<HTMLDivElement>;
  rows: RefObject<HTMLDivElement>;
  /** Over the list and the bar, where nothing clips. */
  layer: RefObject<HTMLDivElement>;
  last: { key: string; index: number; own: boolean; text?: string } | undefined;
  /** It arrived live, at the end (`useLiveRise`): not the opening nor a page of history. */
  live: boolean;
  /** Where the list was scrolled before this arrival. */
  scrolledTo: RefObject<number>;
};

/**
 * What moves when the conversation gets a new last row (CHAT-MOTION e): the
 * messages above glide up and, if it is the text just sent from here, its
 * bubble flies from the field. Call it after the list has gone to its end.
 */
export function useArrivalMotion(p: ArrivalMotion): void {
  const now = useRef(p);
  now.current = p;
  const land = useRef<(() => void) | null>(null);
  const lastKey = p.last?.key;
  useLayoutEffect(() => {
    const { list, rows, layer, last, live, scrolledTo } = now.current;
    if (!live || !last || !list.current || !rows.current) return;
    // One at a time: a second message lands the first at once.
    land.current?.();
    land.current = null;
    const before = scrolledTo.current ?? 0;
    const row = rows.current.querySelector<HTMLElement>(`[data-index="${last.index}"]`);
    const bubble = row?.querySelector<HTMLElement>('[data-bubble]');
    const launch = last.own && row && bubble ? claimLaunch(last.text) : null;
    if (launch && row && bubble) {
      // The flight takes the place of the rise; unseen from its first frame.
      row.style.animation = 'none';
      bubble.style.visibility = 'hidden';
    }
    // Same frame, once the new row has been measured and the list is at its end.
    const frame = requestAnimationFrame(() => {
      if (launch && bubble && layer.current) land.current = flyTo(bubble, layer.current, launch.from);
      if (list.current && rows.current) glideUp(rows.current, list.current.scrollTop - before);
    });
    land.current = () => {
      cancelAnimationFrame(frame);
      if (bubble) bubble.style.visibility = '';
    };
  }, [lastKey]);
  useEffect(() => () => land.current?.(), []);
}

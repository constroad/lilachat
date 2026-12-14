import { useCallback, useRef } from 'react';
import type { View } from 'react-native';
import type { Rect } from './menuPlacement';

/**
 * Where each message is on screen, for the long-press menu that floats over
 * it (`MessageMenuOverlay`, José 14/12). A bubble registers its own view; any
 * other cell (a sticker pair, a flat row, a notice) its cell. The list
 * registers itself too: the dimmed area is the conversation, never the header
 * with the selection's actions.
 */
const bubbles = new Map<string, View>();
const cells = new Map<string, View>();
const lists = new Map<string, View>();

export const anchorKey = (chatId: string, seq: number): string => `${chatId}:${seq}`;
export type AnchorKind = 'bubble' | 'cell' | 'list';
const registry: Record<AnchorKind, Map<string, View>> = { bubble: bubbles, cell: cells, list: lists };

/** A ref callback that keeps `key` pointing at the mounted view, and forgets only its own view on unmount. */
export function useAnchorRef(kind: AnchorKind, key: string | null): (view: View | null) => void {
  const mounted = useRef<{ key: string; view: View } | null>(null);
  return useCallback(
    (view: View | null) => {
      const map = registry[kind];
      const previous = mounted.current;
      if (previous && map.get(previous.key) === previous.view) map.delete(previous.key);
      mounted.current = view && key ? { key, view } : null;
      if (view && key) map.set(key, view);
    },
    [kind, key]
  );
}

function measure(view: View | undefined): Promise<Rect | null> {
  if (!view) return Promise.resolve(null);
  return new Promise((resolve) => view.measureInWindow((x, y, width, height) => resolve(width > 0 && height > 0 ? { x, y, width, height } : null)));
}

/** The message's rectangle in the window: its bubble, else its cell; `null` when it is not drawn. */
export async function measureMessage(chatId: string, seq: number): Promise<Rect | null> {
  const key = anchorKey(chatId, seq);
  return (await measure(bubbles.get(key))) ?? measure(cells.get(key));
}

export const measureList = (chatId: string): Promise<Rect | null> => measure(lists.get(chatId));

/** A drag on the list moves the message from under its menu: the menu closes. */
const dragListeners = new Set<() => void>();
export function onListDrag(listener: () => void): () => void {
  dragListeners.add(listener);
  return () => dragListeners.delete(listener);
}
export function notifyListDrag(): void {
  for (const listener of [...dragListeners]) listener();
}

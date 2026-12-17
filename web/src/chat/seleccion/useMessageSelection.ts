import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isSelectable, NO_SELECTION, selectRange, startSelection, toggleGroup, toggleSeq, type Selection } from './messageSelection';
import type { MensajeEnPantalla } from '../types';
import { useBackCloses } from '../../pwa/useBackCloses';

/**
 * The choice lives outside React's state (as in the APK, 14/12): each row reads
 * only whether IT is chosen, so choosing one more redraws that row, not the list.
 */
export type SelectionStore = { get: () => Selection; set: (next: Selection) => void; subscribe: (listener: () => void) => () => void };

export function createSelectionStore(): SelectionStore {
  let current: Selection = NO_SELECTION;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (next) => {
      current = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type MessageSelectionController = {
  store: SelectionStore;
  start: (seq: number) => void;
  click: (seq: number, range: boolean) => void;
  clickGroup: (seqs: readonly number[]) => void;
  clear: () => void;
};

const ROW_OFF = 0;
const ROW_FREE = 1;
const ROW_CHOSEN = 2;

/** One row's view: 0 = no selection mode, 1 = mode on and not chosen, 2 = chosen. A number, so only a change redraws. */
export function useRowSelection(store: SelectionStore | undefined, seq: number): { active: boolean; chosen: boolean } {
  const state = useSyncExternalStore(store?.subscribe ?? noSubscribe, () => {
    const selection = store?.get() ?? NO_SELECTION;
    return !selection.active ? ROW_OFF : selection.seqs.has(seq) ? ROW_CHOSEN : ROW_FREE;
  });
  return { active: state !== ROW_OFF, chosen: state === ROW_CHOSEN };
}
const noSubscribe = () => () => undefined;

/** The open chat's choice: it ends when the chat changes and with Esc. */
export function useMessageSelection(chatId: string, messages: readonly MensajeEnPantalla[] | null) {
  const [store] = useState(createSelectionStore);
  // Read at the click: the list keeps changing and only a shift-click needs it.
  const shown = useRef(messages);
  shown.current = messages;
  const selection = useSyncExternalStore(store.subscribe, store.get);
  const [controller] = useState<MessageSelectionController>(() => ({
    store,
    start: (seq) => store.set(startSelection(seq)),
    click: (seq, range) => store.set(range ? selectRange(store.get(), seq, (shown.current ?? []).filter(isSelectable).map((message) => message.seq)) : toggleSeq(store.get(), seq)),
    clickGroup: (seqs) => store.set(toggleGroup(store.get(), seqs)),
    clear: () => store.set(NO_SELECTION),
  }));
  useEffect(() => {
    return () => controller.clear();
  }, [chatId, controller]);
  useBackCloses(selection.active, () => controller.clear());
  useEffect(() => {
    if (!selection.active) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && controller.clear();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selection.active, controller]);
  return { controller, selection };
}

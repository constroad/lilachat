/**
 * The messages chosen with a long press, outside React state (José 14/12):
 * as a prop of every cell, choosing one message redrew every row on screen.
 * Each row reads only whether ITS messages are chosen (`useSyncExternalStore`
 * over `chosenAmong`), so a second choice redraws two rows, not twenty.
 */
export type SelectionStore = {
  get: () => ReadonlySet<number>;
  subscribe: (listener: () => void) => () => void;
  toggle: (seq: number) => void;
  clear: () => void;
};

/** The one empty selection: clearing twice gives the same object, so nothing redraws. */
export const NO_SELECTION: ReadonlySet<number> = new Set<number>();

export function createSelectionStore(): SelectionStore {
  let chosen: ReadonlySet<number> = NO_SELECTION;
  const listeners = new Set<() => void>();
  const set = (next: ReadonlySet<number>) => {
    chosen = next.size === 0 ? NO_SELECTION : next;
    for (const listener of [...listeners]) listener();
  };
  return {
    get: () => chosen,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    toggle: (seq) => {
      const next = new Set(chosen);
      if (next.has(seq)) next.delete(seq);
      else next.add(seq);
      set(next);
    },
    clear: () => {
      if (chosen !== NO_SELECTION) set(NO_SELECTION);
    },
  };
}

/** Which of a cell's messages are chosen, as a string: equal strings keep the row from redrawing. */
export function chosenAmong(chosen: ReadonlySet<number>, seqs: readonly number[]): string {
  return seqs.filter((seq) => chosen.has(seq)).join(',');
}

import { describe, expect, it, vi } from 'vitest';
import { chosenAmong, createSelectionStore, NO_SELECTION } from './selectionStore';

describe('createSelectionStore', () => {
  it('starts empty with the shared empty set', () => {
    expect(createSelectionStore().get()).toBe(NO_SELECTION);
  });

  it('toggles a message in and out and tells the listeners', () => {
    // Arrange
    const store = createSelectionStore();
    const listener = vi.fn();
    store.subscribe(listener);
    // Act
    store.toggle(5);
    const afterAdd = store.get();
    store.toggle(5);
    // Assert
    expect([...afterAdd]).toEqual([5]);
    expect(store.get()).toBe(NO_SELECTION);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('a new set on every change, so a snapshot comparison sees it', () => {
    const store = createSelectionStore();
    store.toggle(1);
    const first = store.get();
    store.toggle(2);
    expect(store.get()).not.toBe(first);
    expect([...store.get()].sort()).toEqual([1, 2]);
  });

  it('clearing returns the same empty set and is silent when nothing was chosen', () => {
    const store = createSelectionStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.clear();
    expect(listener).not.toHaveBeenCalled();
    store.toggle(3);
    store.clear();
    expect(store.get()).toBe(NO_SELECTION);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('an unsubscribed listener hears nothing more', () => {
    const store = createSelectionStore();
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    stop();
    store.toggle(1);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('chosenAmong', () => {
  it('names the chosen seqs of a cell as a stable string', () => {
    expect(chosenAmong(new Set([4, 9]), [9, 3, 4])).toBe('9,4');
  });

  it('is empty when none of the cell is chosen', () => {
    expect(chosenAmong(new Set([1]), [2, 3])).toBe('');
    expect(chosenAmong(NO_SELECTION, [2])).toBe('');
  });
});

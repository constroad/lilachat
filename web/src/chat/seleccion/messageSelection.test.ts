import { describe, expect, it } from 'vitest';
import { isSelectable, NO_SELECTION, orderedBatch, selectRange, startSelection, toggleGroup, toggleSeq } from './messageSelection';

describe('message selection', () => {
  it('starts with the message the menu was opened on', () => {
    // Act
    const selection = startSelection(7);
    // Assert
    expect(selection.active).toBe(true);
    expect([...selection.seqs]).toEqual([7]);
    expect(selection.anchor).toBe(7);
  });

  it('adds and removes with a click; the last one out ends the mode', () => {
    // Arrange
    const two = toggleSeq(startSelection(3), 5);
    // Act
    const one = toggleSeq(two, 3);
    const none = toggleSeq(one, 5);
    // Assert
    expect([...two.seqs].sort()).toEqual([3, 5]);
    expect([...one.seqs]).toEqual([5]);
    expect(none).toMatchObject({ active: false, anchor: null });
  });

  it('shift-click takes the selectable range in either direction', () => {
    // Arrange
    const selectable = [2, 4, 6, 8, 10];
    // Act
    const down = selectRange(startSelection(4), 8, selectable);
    const up = selectRange(startSelection(8), 2, selectable);
    // Assert
    expect([...down.seqs].sort((a, b) => a - b)).toEqual([4, 6, 8]);
    expect([...up.seqs].sort((a, b) => a - b)).toEqual([2, 4, 6, 8]);
    expect(down.anchor).toBe(8);
  });

  it('shift-click without an anchor is a plain toggle', () => {
    expect([...selectRange(NO_SELECTION, 4, [2, 4]).seqs]).toEqual([4]);
  });
});

describe('orderedBatch', () => {
  const messages = [
    { seq: 9, clientKey: 'c' },
    { seq: 2, clientKey: 'a' },
    { seq: 5, clientKey: 'b', deletedAt: '2026-12-14T10:00:00Z' },
    { seq: 0, clientKey: 'p', estado: 'enviando' },
    { seq: 4, clientKey: 'd' },
  ];

  it('sends the chosen ones oldest first', () => {
    expect(orderedBatch(messages, new Set([9, 2, 4])).map((one) => one.clientKey)).toEqual(['a', 'd', 'c']);
  });

  it('leaves out a message deleted or still sending', () => {
    expect(orderedBatch(messages, new Set([5, 0, 9])).map((one) => one.clientKey)).toEqual(['c']);
  });

  it('is empty when nothing is chosen', () => {
    expect(orderedBatch(messages, new Set())).toEqual([]);
  });
});

describe('isSelectable', () => {
  it('takes a live text, photo or card', () => {
    expect(isSelectable({ seq: 1, kind: 'text', body: 'hola' })).toBe(true);
    expect(isSelectable({ seq: 2, kind: 'image', media: {} })).toBe(true);
  });

  it('refuses a system line, an empty or deleted message, and one still sending', () => {
    expect(isSelectable({ seq: 1, kind: 'system', body: 'X se unió' })).toBe(false);
    expect(isSelectable({ seq: 2, kind: 'text', body: '  ' })).toBe(false);
    expect(isSelectable({ seq: 3, kind: 'text', body: 'a', deletedAt: '2026-12-14T10:00:00Z' })).toBe(false);
    expect(isSelectable({ seq: 0, kind: 'text', body: 'a', estado: 'enviando' })).toBe(false);
  });
});

describe('toggleGroup', () => {
  it('adds a whole album and takes it out whole', () => {
    // Arrange
    const start = startSelection(1);
    // Act
    const added = toggleGroup(start, [4, 5, 6]);
    const removed = toggleGroup(added, [4, 5, 6]);
    // Assert
    expect([...added.seqs].sort((a, b) => a - b)).toEqual([1, 4, 5, 6]);
    expect([...removed.seqs]).toEqual([1]);
  });

  it('ends the mode when the album was all there was, and ignores an empty one', () => {
    const one = startSelection(4);
    expect(toggleGroup(one, [])).toBe(one);
    expect(toggleGroup({ active: true, seqs: new Set([4, 5]), anchor: 4 }, [4, 5]).active).toBe(false);
  });
});

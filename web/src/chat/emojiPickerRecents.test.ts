import { beforeEach, describe, expect, it } from 'vitest';
import { frozenSuggested, mergedSuggested, SUGGESTED_KEY } from './emojiPickerRecents';

/** José 30/11: in the picker the recents row moved after each tap, so the same spot sent another emoji. */
const entry = (unified: string, count: number) => ({ unified, original: unified, count });

describe('mergedSuggested', () => {
  it('applies the picks in order, counting each one', () => {
    // Arrange
    const stored = [entry('1f600', 3), entry('1f44d', 1)];
    // Act
    const merged = mergedSuggested(stored, ['1f44d', '1f525', '1f44d']);
    // Assert
    expect(merged).toEqual([entry('1f44d', 3), entry('1f525', 1), entry('1f600', 3)]);
  });

  it('keeps the picker own limit', () => {
    const stored = Array.from({ length: 14 }, (_, index) => entry(`e${index}`, 1));
    expect(mergedSuggested(stored, ['new'])).toHaveLength(14);
    expect(mergedSuggested(stored, ['new'])[0]).toEqual(entry('new', 1));
  });
});

describe('frozenSuggested', () => {
  beforeEach(() => localStorage.clear());

  it('what the picker wrote on a tap is put back, so its row does not move while open', () => {
    // Arrange
    const before = JSON.stringify([entry('1f600', 1), entry('1f44d', 1)]);
    localStorage.setItem(SUGGESTED_KEY, before);
    const session = frozenSuggested(localStorage);
    // Act: the picker writes its reordered list, then tells us
    localStorage.setItem(SUGGESTED_KEY, JSON.stringify([entry('1f44d', 2), entry('1f600', 1)]));
    session.pick('1f44d');
    // Assert
    expect(localStorage.getItem(SUGGESTED_KEY)).toBe(before);
  });

  it('closing stores every pick of the session, in order', () => {
    // Arrange
    localStorage.setItem(SUGGESTED_KEY, JSON.stringify([entry('1f600', 1)]));
    const session = frozenSuggested(localStorage);
    // Act
    session.pick('1f525');
    session.pick('1f44d');
    session.close();
    // Assert
    expect(JSON.parse(localStorage.getItem(SUGGESTED_KEY) ?? '[]')).toEqual([entry('1f44d', 1), entry('1f525', 1), entry('1f600', 1)]);
  });

  it('with nothing stored the row stays empty while open, and closing without picks writes nothing', () => {
    // Arrange
    const session = frozenSuggested(localStorage);
    // Act
    localStorage.setItem(SUGGESTED_KEY, JSON.stringify([entry('1f600', 1)]));
    session.pick('1f600');
    // Assert
    expect(localStorage.getItem(SUGGESTED_KEY)).toBeNull();
    frozenSuggested(localStorage).close();
    expect(localStorage.length).toBe(0);
  });

  it('a corrupt stored value counts as empty', () => {
    localStorage.setItem(SUGGESTED_KEY, '{not json');
    const session = frozenSuggested(localStorage);
    session.pick('1f600');
    session.close();
    expect(JSON.parse(localStorage.getItem(SUGGESTED_KEY) ?? '[]')).toEqual([entry('1f600', 1)]);
  });
});

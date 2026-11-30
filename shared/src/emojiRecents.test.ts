import { describe, expect, it } from 'vitest';
import { closeRecents, openRecents, pickRecent, withRecentEmoji } from './emojiRecents.js';

/** José 30/11: tapping the same emoji several times must keep hitting the same emoji. */
describe('withRecentEmoji', () => {
  it('puts the emoji first, once, and keeps the limit', () => {
    // Arrange
    const recents = ['😀', '👍', '🎉'];
    // Act
    const moved = withRecentEmoji(recents, '🎉', 3);
    const added = withRecentEmoji(recents, '🔥', 3);
    // Assert
    expect(moved).toEqual(['🎉', '😀', '👍']);
    expect(added).toEqual(['🔥', '😀', '👍']);
  });

  it('ignores a blank pick', () => {
    expect(withRecentEmoji(['😀'], ' ', 5)).toEqual(['😀']);
  });
});

describe('recents while the picker is open', () => {
  it('the shown row never moves while picking, whatever is picked', () => {
    // Arrange
    let session = openRecents(['😀', '👍', '🎉']);
    // Act
    session = pickRecent(session, '🎉');
    session = pickRecent(session, '🎉');
    session = pickRecent(session, '🔥');
    // Assert
    expect(session.shown).toEqual(['😀', '👍', '🎉']);
    expect(session.picked).toEqual(['🎉', '🎉', '🔥']);
  });

  it('an empty row stays empty while open (the grid under the finger does not shift a row down)', () => {
    const session = pickRecent(openRecents([]), '😀');
    expect(session.shown).toEqual([]);
  });

  it('closing applies the picks in order: the last one picked comes first', () => {
    // Arrange
    const session = pickRecent(pickRecent(pickRecent(openRecents(['😀', '👍']), '🎉'), '🎉'), '👍');
    // Act
    const next = closeRecents(session, 32);
    // Assert
    expect(next).toEqual(['👍', '🎉', '😀']);
  });

  it('closing without picks keeps the same order and respects the limit', () => {
    expect(closeRecents(openRecents(['a', 'b', 'c']), 2)).toEqual(['a', 'b']);
    expect(closeRecents(pickRecent(openRecents(['a', 'b']), 'c'), 2)).toEqual(['c', 'a']);
  });
});

import { describe, expect, it } from 'vitest';
import { choiceRowHeight } from './choiceRow';

describe('the rows of a long list', () => {
  it('a row with dates has room for them, also with a big letter; the others stay as they were', () => {
    expect(choiceRowHeight(false, 1.3)).toBe(60);
    expect(choiceRowHeight(true, 1)).toBe(84);
    expect(choiceRowHeight(true, 1.3)).toBe(110);
    expect(choiceRowHeight(true, 0.85)).toBe(84);
  });
});

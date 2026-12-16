import { describe, expect, it } from 'vitest';
import { overBarRoom } from './overBarRoom';

describe('overBarRoom: what fits between the header and the bar (José 16/12: the first command hid under the header of a turned tablet)', () => {
  it('an upright phone has room for the whole card', () => {
    expect(overBarRoom({ windowHeight: 914, keyboardHeight: 340, topInset: 24 }, 302)).toBe(302);
  });

  it('a turned tablet with the keyboard up gives what is left', () => {
    expect(overBarRoom({ windowHeight: 800, keyboardHeight: 368, topInset: 24 }, 302)).toBe(800 - 368 - 24 - 64 - 80);
  });

  it('a turned phone with the keyboard up has no room: no card, or it would cover the field', () => {
    expect(overBarRoom({ windowHeight: 411, keyboardHeight: 250, topInset: 0 }, 302)).toBe(0);
  });
});

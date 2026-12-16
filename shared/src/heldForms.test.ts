import { describe, expect, it } from 'vitest';
import { createHold } from './heldForms.js';

describe('what is held while the phone turns', () => {
  it('comes back, goes when let go, and expires', () => {
    let now = 0;
    const hold = createHold<string>(100, () => now);
    hold.keep('chat-1', 'draft');
    expect(hold.read('chat-1')).toBe('draft');
    expect(hold.read('chat-2')).toBeUndefined();
    now = 101;
    expect(hold.read('chat-1')).toBeUndefined();
    hold.keep('chat-1', 'again');
    hold.release('chat-1');
    expect(hold.read('chat-1')).toBeUndefined();
  });
});

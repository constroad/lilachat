import { describe, expect, it } from 'vitest';
import { OPENING_HOLD_MS, threadMayShow } from './openingHold';

describe('threadMayShow', () => {
  it('waits for the server replies', () => {
    expect(threadMayShow(false, 0)).toBe(false);
    expect(threadMayShow(false, OPENING_HOLD_MS - 1)).toBe(false);
  });

  it('shows once they are here', () => {
    expect(threadMayShow(true, 0)).toBe(true);
  });

  it('does not wait without network', () => {
    expect(threadMayShow(false, 0, true)).toBe(true);
  });

  it('never waits past the cap, even without an answer', () => {
    expect(threadMayShow(false, OPENING_HOLD_MS)).toBe(true);
  });
});

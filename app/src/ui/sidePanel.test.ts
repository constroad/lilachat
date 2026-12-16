import { describe, expect, it } from 'vitest';
import { chatHeaderShowsBack } from './sidePanel';

describe('chatHeaderShowsBack (One UI batch 3)', () => {
  it('beside the list there is no back arrow', () => {
    expect(chatHeaderShowsBack(true)).toBe(false);
  });
  it('alone on the stack (upright phone, or pushed from a notice) the arrow stays', () => {
    expect(chatHeaderShowsBack(false)).toBe(true);
  });
});

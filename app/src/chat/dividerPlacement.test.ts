import { describe, expect, it } from 'vitest';
import { DIVIDER_GAP_DP, dividerIsFinal, dividerPlacement } from './divisorNoLeidos';

/** José 18/12 (#planta): at 15 % of the screen the first unread sat under the floating «Ponme al día». */
describe('dividerPlacement', () => {
  it('goes just under the bands floating over the list', () => {
    expect(dividerPlacement(50, 60)).toEqual({ index: 50, animated: false, viewPosition: 0, viewOffset: -(60 + DIVIDER_GAP_DP) });
  });

  it('without bands, a little under the top', () => {
    expect(dividerPlacement(3, 0).viewOffset).toBeLessThan(0);
  });
});

/** José 18/12: 55 unread and a page of 50, the divider went to the first loaded row and the list stayed at the top. */
describe('dividerIsFinal', () => {
  it('final when the rows loaded reach what was read', () => {
    expect(dividerIsFinal(80, 79)).toBe(true);
    expect(dividerIsFinal(60, 79)).toBe(true);
  });

  it('provisional when the first loaded row is already past the first unread', () => {
    expect(dividerIsFinal(85, 79)).toBe(false);
  });
});

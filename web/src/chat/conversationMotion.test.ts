import { describe, expect, it } from 'vitest';
import { BACK_WINDOW_MS, listEntersBack, openingRisePlan, RISE_STAGGER_MS, riseDelayOf } from './conversationMotion';

const row = (key: string, start: number, size = 60) => ({ key, start, end: start + size });

describe('openingRisePlan', () => {
  it('staggers the rows on screen top-down, 35 ms apart', () => {
    const plan = openingRisePlan([row('a', 0), row('b', 60), row('c', 120)], { top: 0, bottom: 400 });
    expect(riseDelayOf(plan, 'a')).toBe(0);
    expect(riseDelayOf(plan, 'b')).toBe(RISE_STAGGER_MS);
    expect(riseDelayOf(plan, 'c')).toBe(2 * RISE_STAGGER_MS);
  });

  it('leaves out the overscan rows above and below the viewport', () => {
    const plan = openingRisePlan([row('above', 0), row('seen', 600), row('below', 1200)], { top: 500, bottom: 1100 });
    expect(riseDelayOf(plan, 'above')).toBeNull();
    expect(riseDelayOf(plan, 'seen')).toBe(0);
    expect(riseDelayOf(plan, 'below')).toBeNull();
  });

  it('counts a row cut by the top edge as on screen', () => {
    const plan = openingRisePlan([row('cut', 470), row('next', 530)], { top: 500, bottom: 900 });
    expect(riseDelayOf(plan, 'cut')).toBe(0);
    expect(riseDelayOf(plan, 'next')).toBe(RISE_STAGGER_MS);
  });

  it('caps the stagger at the tenth row: a tall screen never waits more than 315 ms', () => {
    const rows = Array.from({ length: 14 }, (_, index) => row(`r${index}`, index * 40, 40));
    const plan = openingRisePlan(rows, { top: 0, bottom: 2000 });
    expect(riseDelayOf(plan, 'r9')).toBe(9 * RISE_STAGGER_MS);
    expect(riseDelayOf(plan, 'r13')).toBe(9 * RISE_STAGGER_MS);
  });

  it('gives nothing to a message that arrives later or a page loaded above', () => {
    const plan = openingRisePlan([row('a', 0)], { top: 0, bottom: 400 });
    expect(riseDelayOf(plan, 'new-one')).toBeNull();
    expect(riseDelayOf(null, 'a')).toBeNull();
  });
});

describe('listEntersBack', () => {
  it('slides the list in when a chat closed just before it mounted', () => {
    expect(listEntersBack(1_000, 1_000 + 120)).toBe(true);
  });

  it('does not slide on the first load or long after a chat closed', () => {
    expect(listEntersBack(null, 5_000)).toBe(false);
    expect(listEntersBack(1_000, 1_000 + BACK_WINDOW_MS + 1)).toBe(false);
  });

  it('ignores a clock that went backwards', () => {
    expect(listEntersBack(2_000, 1_000)).toBe(false);
  });
});

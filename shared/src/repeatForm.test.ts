import { describe, expect, it } from 'vitest';
import { chooseRecurrence, toggleRepeatDay, withEvery } from './repeatForm.js';

/** Tue 20 Oct 2026, 9:00 in Lima. */
const STARTS = new Date(Date.UTC(2026, 9, 20, 14, 0));

describe('chooseRecurrence', () => {
  it('weekly starts on the start day, and keeps the days already chosen', () => {
    expect(chooseRecurrence('weekly', undefined, STARTS)).toEqual({ weekdays: [2] });
    expect(chooseRecurrence('weekly', { weekdays: [1, 4] }, STARTS)).toEqual({ weekdays: [1, 4] });
  });
  it('monthly is anchored to its day', () => {
    expect(chooseRecurrence('monthly', undefined, STARTS)).toEqual({ monthDay: 'same', day: 20 });
    expect(chooseRecurrence('monthly', { monthDay: 'last' }, STARTS)).toEqual({ monthDay: 'last', day: 20 });
  });
  it('once and daily need no rule', () => {
    expect(chooseRecurrence('once', { weekdays: [1] }, STARTS)).toBeUndefined();
    expect(chooseRecurrence('daily', { weekdays: [1] }, STARTS)).toBeUndefined();
  });
  it('with a date half written (the web field) it does not break', () => {
    expect(chooseRecurrence('weekly', undefined, new Date('nada'))).toEqual({ weekdays: [1] });
    expect(chooseRecurrence('monthly', undefined, new Date('nada'))).toEqual({ monthDay: 'same' });
  });
});

describe('toggleRepeatDay', () => {
  it('adds and removes a day, never the last one', () => {
    expect(toggleRepeatDay({ weekdays: [2] }, 4)).toEqual({ weekdays: [2, 4] });
    expect(toggleRepeatDay({ weekdays: [2, 4], every: 2 }, 2)).toEqual({ weekdays: [4], every: 2 });
    expect(toggleRepeatDay({ weekdays: [2] }, 2)).toBeNull();
  });
});

describe('withEvery', () => {
  it('stays between 1 and 99', () => {
    expect(withEvery(undefined, 0)).toEqual({ every: 1 });
    expect(withEvery({ weekdays: [2] }, 3)).toEqual({ weekdays: [2], every: 3 });
    expect(withEvery(undefined, 120)).toEqual({ every: 99 });
  });
});

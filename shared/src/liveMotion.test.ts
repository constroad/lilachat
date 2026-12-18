import { describe, expect, it } from 'vitest';
import { bandMark, LIVE_FILL_MS, liveCardKey, livePartKey, liveStep } from './liveMotion.js';

describe('a value that changes live', () => {
  it('does not move the first time it is seen (opening, history, scroll)', () => {
    expect(liveStep(null, 'c:5', 10)).toEqual({ memo: { key: 'c:5', value: 10 }, from: null });
  });

  it('moves from the old value to the new one when the same card changes', () => {
    expect(liveStep({ key: 'c:5', value: 10 }, 'c:5', 14).from).toBe(10);
    expect(liveStep({ key: 'c:5', value: 14 }, 'c:5', 9).from).toBe(14);
  });

  it('never moves when nothing changed, for another card in a recycled cell, or without a key', () => {
    expect(liveStep({ key: 'c:5', value: 10 }, 'c:5', 10).from).toBeNull();
    expect(liveStep({ key: 'c:5', value: 10 }, 'c:6', 14)).toEqual({ memo: { key: 'c:6', value: 14 }, from: null });
    expect(liveStep({ key: null, value: 10 }, null, 14).from).toBeNull();
  });
});

describe('the band of what is kept on the phone', () => {
  it('a cloud while some wait, a check when all went, never a check with one refused', () => {
    expect(bandMark({ waiting: 2, stuck: 0, sent: false })).toBe('upload');
    expect(bandMark({ waiting: 0, stuck: 0, sent: true })).toBe('done');
    expect(bandMark({ waiting: 0, stuck: 1, sent: true })).toBe('alert');
    expect(bandMark({ waiting: 1, stuck: 1, sent: true })).toBe('alert');
  });
});

it('the fill lasts what José approved (500-700 ms)', () => {
  expect(LIVE_FILL_MS).toBeGreaterThanOrEqual(500);
  expect(LIVE_FILL_MS).toBeLessThanOrEqual(700);
});

it('only a card of the conversation has a key; a block part hangs from it', () => {
  expect(liveCardKey('c1', 7)).toBe('c1:7');
  expect(liveCardKey('c1', 0)).toBeNull();
  expect(liveCardKey('c1', 7, true)).toBeNull();
  expect(livePartKey('c1:7', 2, 'tank:T1')).toBe('c1:7:2:tank:T1');
  expect(livePartKey(null, 2, 'bar')).toBeNull();
  expect(livePartKey('c1:7', null, 'bar')).toBeNull();
});

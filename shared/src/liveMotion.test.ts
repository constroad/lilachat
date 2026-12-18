import { describe, expect, it } from 'vitest';
import { bandMark, createLiveEntries, LIVE_ENTRY_CAP, LIVE_FILL_MS, LIVE_STAGGER_MS, liveCardKey, liveEntryKey, livePartKey, liveStep } from './liveMotion.js';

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

describe('a card that appears (José 18/12)', () => {
  it('fills its parts once, one after the other', () => {
    const entries = createLiveEntries();
    expect(entries.claim('c:5:0:tank:A', 1000)).toBe(0);
    expect(entries.claim('c:5:0:tank:B', 1000)).toBe(LIVE_STAGGER_MS);
    expect(entries.claim('c:5:0:tank:C', 1000)).toBe(2 * LIVE_STAGGER_MS);
  });

  it('never again: scrolling back, a re-render or a recycled cell shows it as it is', () => {
    const entries = createLiveEntries();
    entries.claim('c:5:0:bar', 1000);
    expect(entries.claim('c:5:0:bar', 5000)).toBeNull();
  });

  it('a second render of the same mount gets the same answer', () => {
    const entries = createLiveEntries();
    expect(entries.claim('a', 1000)).toBe(0);
    expect(entries.claim('b', 1000)).toBe(LIVE_STAGGER_MS);
    expect(entries.claim('b', 1010)).toBe(LIVE_STAGGER_MS);
  });

  it('a card that appears later starts at once', () => {
    const entries = createLiveEntries();
    entries.claim('a', 1000);
    entries.claim('b', 1000);
    expect(entries.claim('c', 3000)).toBe(0);
  });

  it('caps the fills running at once; the rest show as they are', () => {
    const entries = createLiveEntries();
    for (let index = 0; index < LIVE_ENTRY_CAP; index += 1) expect(entries.claim(`t${index}`, 1000)).not.toBeNull();
    expect(entries.claim('over', 1000)).toBeNull();
    expect(entries.claim('later', 1000 + LIVE_STAGGER_MS * LIVE_ENTRY_CAP + LIVE_FILL_MS)).toBe(0);
  });

  it('without a key nothing fills', () => {
    expect(createLiveEntries().claim(null, 1000)).toBeNull();
  });

  it('the key of a message, of a thread reply and of an answer only for me', () => {
    expect(liveEntryKey('c1', 7)).toBe('c1:7');
    expect(liveEntryKey('c1', 0, 'cmd-9')).toBe('c1:answer:cmd-9');
    expect(liveEntryKey('c1', 0)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { gapBeforeDivider, holdOpening, OPENING_HOLD_MS, READ_CONTEXT_ABOVE_DIVIDER } from './openingHold';

const base = { detailReady: true, unread: 0, readSeq: 10, newestSeq: 10, lastSeqAtOpen: 10, elapsedMs: 0 };

describe('holdOpening', () => {
  it('shows at once when everything is on the phone', () => {
    expect(holdOpening(base)).toBe(false);
  });

  it('waits for the member detail the first time', () => {
    expect(holdOpening({ ...base, detailReady: false })).toBe(true);
  });

  it('waits for known unread that are not on the phone yet', () => {
    // Arrange: 3 unread, the phone has up to 17, the server up to 20.
    const opening = { ...base, unread: 3, readSeq: 17, newestSeq: 17, lastSeqAtOpen: 20 };
    // Act + Assert
    expect(holdOpening(opening)).toBe(true);
    expect(holdOpening({ ...opening, newestSeq: 20 })).toBe(false);
  });

  it('does not wait for missing messages that are not unread', () => {
    expect(holdOpening({ ...base, unread: 0, newestSeq: 8, lastSeqAtOpen: 10 })).toBe(false);
  });

  it('does not wait without the read position or the last seq', () => {
    expect(holdOpening({ ...base, unread: 2, readSeq: undefined, newestSeq: 1, lastSeqAtOpen: 5 })).toBe(false);
    expect(holdOpening({ ...base, unread: 2, newestSeq: 1, lastSeqAtOpen: undefined })).toBe(false);
  });

  it('shows at once with unread already on the phone, without waiting for the server page (José 14/12)', () => {
    // Arrange: prefetch stored 18..20; the page reaches the last seq with no gap.
    const opening = { ...base, unread: 3, readSeq: 17, newestSeq: 20, lastSeqAtOpen: 20, serverPageReady: false, gapBeforeDivider: false };
    // Act + Assert
    expect(holdOpening(opening)).toBe(false);
  });

  it('waits for the server page when read messages are missing near the divider', () => {
    const opening = { ...base, unread: 3, readSeq: 17, newestSeq: 20, lastSeqAtOpen: 20, gapBeforeDivider: true };
    expect(holdOpening({ ...opening, serverPageReady: false })).toBe(true);
    expect(holdOpening({ ...opening, serverPageReady: true })).toBe(false);
  });

  it('a gap without unread does not hold: the list opens at the end', () => {
    expect(holdOpening({ ...base, unread: 0, serverPageReady: false, gapBeforeDivider: true })).toBe(false);
  });

  it('never waits for the server page offline or past the cap', () => {
    const gap = { ...base, unread: 3, serverPageReady: false, gapBeforeDivider: true };
    expect(holdOpening({ ...gap, offline: true })).toBe(false);
    expect(holdOpening({ ...gap, elapsedMs: OPENING_HOLD_MS })).toBe(false);
  });

  it('never waits without network: nothing missing can arrive', () => {
    expect(holdOpening({ ...base, detailReady: false, unread: 3, newestSeq: 1, lastSeqAtOpen: 9, offline: true })).toBe(false);
  });

  it('never waits past the cap, whatever is missing', () => {
    expect(holdOpening({ ...base, detailReady: false, unread: 3, newestSeq: 1, lastSeqAtOpen: 9, elapsedMs: OPENING_HOLD_MS })).toBe(false);
  });
});

describe('gapBeforeDivider', () => {
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

  it('no gap when the page is contiguous up to the last seq', () => {
    expect(gapBeforeDivider(range(1, 20), 17, 20)).toBe(false);
  });

  it('finds read messages missing just above the divider', () => {
    // Arrange: the phone had 1..10, then a live message 16..20; 11..15 were read elsewhere.
    const seqs = [...range(1, 10), ...range(16, 20)];
    // Act + Assert
    expect(gapBeforeDivider(seqs, 15, 20)).toBe(true);
  });

  it('finds unread missing in the middle even when the newest is here', () => {
    expect(gapBeforeDivider([...range(1, 17), 19, 20], 17, 20)).toBe(true);
  });

  it('ignores gaps far above what the opening shows', () => {
    const farGap = [...range(1, 5), ...range(10, 60)];
    expect(gapBeforeDivider(farGap, 58, 60)).toBe(false);
    expect(10).toBeLessThan(58 - READ_CONTEXT_ABOVE_DIVIDER);
  });

  it('does not ask for messages before the first one of the chat', () => {
    expect(gapBeforeDivider(range(1, 6), 3, 6)).toBe(false);
  });

  it('counts a page that does not reach the last seq as a gap', () => {
    expect(gapBeforeDivider(range(1, 18), 17, 20)).toBe(true);
  });

  it('an empty page or unknown positions say nothing', () => {
    expect(gapBeforeDivider([], 17, 20)).toBe(false);
    expect(gapBeforeDivider(range(1, 5), undefined, 20)).toBe(false);
    expect(gapBeforeDivider(range(1, 5), 3, undefined)).toBe(false);
  });

  it('ignores order and duplicates', () => {
    expect(gapBeforeDivider([20, 19, 18, 18, 17, ...range(1, 16)], 17, 20)).toBe(false);
  });
});

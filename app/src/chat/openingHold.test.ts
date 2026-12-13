import { describe, expect, it } from 'vitest';
import { holdOpening, OPENING_HOLD_MS } from './openingHold';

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

  it('waits for the server page when there are unread, so read messages do not land above the divider', () => {
    expect(holdOpening({ ...base, unread: 3, serverPageReady: false })).toBe(true);
    expect(holdOpening({ ...base, unread: 3, serverPageReady: true })).toBe(false);
  });

  it('does not wait for the server page without unread: the list opens at the end', () => {
    expect(holdOpening({ ...base, unread: 0, serverPageReady: false })).toBe(false);
  });

  it('never waits for the server page offline or past the cap', () => {
    expect(holdOpening({ ...base, unread: 3, serverPageReady: false, offline: true })).toBe(false);
    expect(holdOpening({ ...base, unread: 3, serverPageReady: false, elapsedMs: OPENING_HOLD_MS })).toBe(false);
  });

  it('never waits without network: nothing missing can arrive', () => {
    expect(holdOpening({ ...base, detailReady: false, unread: 3, newestSeq: 1, lastSeqAtOpen: 9, offline: true })).toBe(false);
  });

  it('never waits past the cap, whatever is missing', () => {
    expect(holdOpening({ ...base, detailReady: false, unread: 3, newestSeq: 1, lastSeqAtOpen: 9, elapsedMs: OPENING_HOLD_MS })).toBe(false);
  });
});

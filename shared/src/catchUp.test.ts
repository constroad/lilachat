import { describe, expect, it } from 'vitest';
import { CATCH_UP_MIN, catchUpCount, catchUpLine, catchUpNext, catchUpSeconds, catchUpShows, offerCatchUp, type CatchUpPhase } from './catchUp';

const ME = '665f1a2b3c4d5e6f70818293';
const OTHER = '665f1a2b3c4d5e6f70818294';

/** «Ponme al día» that makes sense (José, 18/10: it showed with 1 unread, and for call lines; audit §46.3). */
describe('catchUpCount', () => {
  const text = (senderId: string) => ({ senderId, kind: 'text' });

  it('counts only real messages of others among the unread', () => {
    const messages = [text(OTHER), text(OTHER), { senderId: OTHER, kind: 'system' }, text(ME), text(OTHER)];
    expect(catchUpCount(messages, 4, ME)).toBe(2);
  });

  it('deleted ones do not count', () => {
    expect(catchUpCount([{ senderId: OTHER, kind: 'text', deletedAt: '2026-10-18T10:00:00Z' }], 1, ME)).toBe(0);
  });

  it('no unread, zero', () => {
    expect(catchUpCount([text(OTHER)], 0, ME)).toBe(0);
  });

  it(`the threshold: under ${CATCH_UP_MIN} they are read at a glance`, () => {
    expect(CATCH_UP_MIN).toBe(10);
  });
});

/** Read down to the end, it is no longer offered (José, 18/10). */
describe('offerCatchUp', () => {
  it('from the threshold, while not read', () => {
    expect(offerCatchUp(CATCH_UP_MIN, false)).toBe(true);
    expect(offerCatchUp(CATCH_UP_MIN - 1, false)).toBe(false);
  });

  it('read to the end, not offered however many', () => {
    expect(offerCatchUp(40, true)).toBe(false);
  });
});

/** The approved prototype (José 18/12): the band folds and leaves, and a summary asked for stays. */
describe('catchUpNext', () => {
  it('goes offered → loading → summary → folding → gone', () => {
    let phase: CatchUpPhase = 'offered';
    for (const event of ['ask', 'answer', 'close', 'folded'] as const) phase = catchUpNext(phase, event);
    expect(phase).toBe('gone');
  });

  it('reading to the end folds an offer, never a summary asked for', () => {
    expect(catchUpNext('offered', 'readToEnd')).toBe('folding');
    expect(catchUpNext('loading', 'readToEnd')).toBe('loading');
    expect(catchUpNext('summary', 'readToEnd')).toBe('summary');
  });

  it('an offer never shown goes away without folding: no «0 sin leer» flash on reaching the end (José 18/12)', () => {
    expect(catchUpNext('offered', 'readToEnd', 0)).toBe('gone');
    expect(catchUpNext('offered', 'readToEnd', CATCH_UP_MIN - 1)).toBe('gone');
    expect(catchUpNext('offered', 'readToEnd', CATCH_UP_MIN)).toBe('folding');
    expect(catchUpShows(0, catchUpNext('offered', 'readToEnd', 0))).toBe(false);
  });

  it('closing while Lila reads folds it too, and a late answer does not bring it back', () => {
    const folding = catchUpNext('loading', 'close');
    expect(folding).toBe('folding');
    expect(catchUpNext(folding, 'answer')).toBe('folding');
  });
});

describe('catchUpShows', () => {
  it('an offer only from the threshold; once asked, until it has folded', () => {
    expect(catchUpShows(CATCH_UP_MIN - 1, 'offered')).toBe(false);
    expect(catchUpShows(CATCH_UP_MIN, 'offered')).toBe(true);
    expect(catchUpShows(3, 'folding')).toBe(true);
    expect(catchUpShows(40, 'gone')).toBe(false);
  });
});

describe('catchUpLine and catchUpSeconds', () => {
  it('says how many, and that Lila is on it once asked', () => {
    expect(catchUpLine(18, 'offered')).toEqual({ title: '18 sin leer', detail: '' });
    expect(catchUpLine(18, 'loading').detail).toBe(' · Obrix te pone al día');
  });

  it('counts real seconds from 1 s', () => {
    expect(catchUpSeconds(1000, 1900)).toBe('');
    expect(catchUpSeconds(1000, 3200)).toBe('2 s');
  });
});

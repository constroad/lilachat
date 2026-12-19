import { describe, expect, it } from 'vitest';
import { pinnedAtOpen } from './pinnedAtOpen';

const NOW = Date.parse('2026-12-18T21:00:00.000Z');
const pin = (seq: number, hoursLeft: number) => ({
  seq,
  por: 'u1',
  en: new Date(NOW - seq * 60_000).toISOString(),
  hasta: new Date(NOW + hoursLeft * 3_600_000).toISOString(),
  vista: { senderId: 'u2', kind: 'text', body: `pinned ${seq}` },
});

describe('pinnedAtOpen', () => {
  it('paints the pins the opening summary carries, without the expired ones', () => {
    const shown = pinnedAtOpen('c1', [pin(3, 5), pin(4, -1)], [], NOW);
    expect(shown.map((one) => one.seq)).toEqual([3]);
  });

  it('a space channel opened without them takes them from the space list on the phone', () => {
    const ownList = [{ id: 'other', fijados: [pin(1, 5)] }];
    const space = [{ id: 'c1', fijados: [pin(7, 5)] }];
    expect(pinnedAtOpen('c1', undefined, [ownList, null, space], NOW).map((one) => one.seq)).toEqual([7]);
  });

  it('the first list that holds the chat wins, even with no pins', () => {
    expect(pinnedAtOpen('c1', undefined, [[{ id: 'c1' }], [{ id: 'c1', fijados: [pin(2, 5)] }]], NOW)).toEqual([]);
  });

  it('nothing known: no band', () => {
    expect(pinnedAtOpen('c1', undefined, [null, undefined], NOW)).toEqual([]);
  });
});

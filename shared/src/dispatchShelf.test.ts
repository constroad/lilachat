import { describe, expect, it } from 'vitest';
import { leftToSendLine, shelfOf, shelved, type ShelfEntry } from './dispatchShelf.js';

const DAY = 24 * 60 * 60_000;
const entry = (over: Partial<ShelfEntry<string>>): ShelfEntry<string> => ({ id: 'a', spaceId: 's', dispatchId: 'd', thermometer: false, keptAt: 10 * DAY, source: 'file://a', ...over });

describe('the photos still on the device', () => {
  it('the same one is kept once; only this space\'s go, and the old ones are let go', () => {
    expect(shelved([entry({})], entry({ source: 'file://b' }))).toEqual([entry({ source: 'file://b' })]);
    const all = [entry({}), entry({ id: 'other', spaceId: 'x' }), entry({ id: 'old', keptAt: 2 * DAY })];
    const { waiting, expired } = shelfOf(all, 's', 10 * DAY);
    expect([waiting.map((one) => one.id), expired.map((one) => one.id)]).toEqual([['a'], ['old']]);
  });

  it('says how many are left, and nothing while they go', () => {
    expect(leftToSendLine([{ kind: 'photo' }])).toBeNull();
    expect(leftToSendLine([{ kind: 'photo', failed: 'x' }])).toBe('Queda 1 foto por subir');
    expect(leftToSendLine([{ kind: 'photo', failed: 'x' }, { kind: 'video', failed: 'x' }])).toBe('Quedan 2 archivos por subir');
  });
});

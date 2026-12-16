import { describe, expect, it } from 'vitest';
import { ARRIVAL_TTL_MS, LiveArrivals } from './liveArrivals';

const live = { opening: false, atEnd: true, reducedMotion: false };
const cells = (...keys: string[]) => keys.map((key) => ({ key, own: key.startsWith('me') }));

describe('LiveArrivals (CHAT-MOTION e)', () => {
  it('the first list is the opening: nothing arrives', () => {
    const arrivals = new LiveArrivals();
    expect(arrivals.update(cells('a', 'b'), live, 0)).toEqual([]);
  });
  it('a row added at the end arrives once', () => {
    const arrivals = new LiveArrivals();
    arrivals.update(cells('a', 'b'), live, 0);
    expect(arrivals.update(cells('a', 'b', 'me1'), live, 10)).toEqual(['me1']);
    expect(arrivals.take('me1', 20)).toEqual({ own: true, at: 10 });
    expect(arrivals.take('me1', 30)).toBeNull();
    // Pending → sent keeps its key: no second arrival.
    expect(arrivals.update(cells('a', 'b', 'me1'), live, 40)).toEqual([]);
  });
  it('a page of history at the start, a catch-up, or reading above do not arrive', () => {
    const arrivals = new LiveArrivals();
    arrivals.update(cells('c', 'd'), live, 0);
    expect(arrivals.update(cells('a', 'b', 'c', 'd'), live, 1)).toEqual([]);
    expect(arrivals.update(cells('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'), live, 2)).toEqual([]);
    expect(arrivals.update(cells('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'), { ...live, atEnd: false }, 3)).toEqual([]);
  });
  it('an arrival nobody claimed in time expires', () => {
    const arrivals = new LiveArrivals();
    arrivals.update(cells('a'), live, 0);
    arrivals.update(cells('a', 'b'), live, 0);
    expect(arrivals.take('b', ARRIVAL_TTL_MS + 1)).toBeNull();
  });
  it('the send origin is taken once and only while fresh', () => {
    const arrivals = new LiveArrivals();
    const rect = { x: 10, y: 700, width: 300, height: 40 };
    arrivals.rememberOrigin(rect, 0);
    expect(arrivals.takeOrigin(100)).toEqual(rect);
    expect(arrivals.takeOrigin(100)).toBeNull();
    arrivals.rememberOrigin(rect, 0);
    expect(arrivals.takeOrigin(ARRIVAL_TTL_MS + 1)).toBeNull();
  });
});

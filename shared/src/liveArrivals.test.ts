import { describe, expect, it } from 'vitest';
import { ARRIVAL_TTL_MS, GLIDE_WINDOW_MS, LiveArrivals } from './liveArrivals.js';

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
    expect(arrivals.expects('me1', 20)).toBe(true);
    expect(arrivals.expects('a', 20)).toBe(false);
    expect(arrivals.take('me1', 20)).toEqual({ own: true, at: 10 });
    expect(arrivals.take('me1', 30)).toBeNull();
    expect(arrivals.expects('me1', 30)).toBe(false);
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
  it('mine arrive while reading above too, and a pick of photos whole', () => {
    const arrivals = new LiveArrivals();
    arrivals.update(cells('a'), live, 0);
    expect(arrivals.update(cells('a', 'me1', 'me2', 'me3', 'me4', 'me5'), { ...live, atEnd: false }, 1)).toHaveLength(5);
  });
  it('the list glides only right after an arrival', () => {
    const arrivals = new LiveArrivals();
    arrivals.update(cells('a'), live, 0);
    expect(arrivals.justArrived(0)).toBe(false);
    arrivals.update(cells('a', 'b'), live, 100);
    expect(arrivals.justArrived(200)).toBe(true);
    expect(arrivals.justArrived(100 + GLIDE_WINDOW_MS + 1)).toBe(false);
  });
});

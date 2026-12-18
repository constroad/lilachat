import { describe, expect, it } from 'vitest';
import { ORBIT, ORBIT_TOTAL_MS, dotAt, orbitAt, orbitFrames, typingFaces, typingWordAt } from './typingOrbit.js';

const places = (progress: number) => [0, 1, 2].map((dot) => Math.round(orbitAt(dot, progress).x * 10) / 10).sort((a, b) => a - b);

describe('the three dots that say someone is writing', () => {
  it('rest 6.5 dp apart, and each step leaves them in the same three places', () => {
    expect(places(0)).toEqual([-6.5, 0, 6.5]);
    expect(places(1)).toEqual(places(0));
    expect(places(2.5)).not.toEqual(places(0));
  });

  it('the one passing to the right goes in front, larger, never past 4 dp nor under 2', () => {
    const left = [0, 1, 2].find((dot) => orbitAt(dot, 0).x < -1)!;
    expect(orbitAt(left, 0.5).scale).toBeGreaterThan(1.2);
    for (let progress = 0; progress <= 6; progress += 0.05) {
      for (const dot of [0, 1, 2]) {
        const size = ORBIT.dot * orbitAt(dot, progress).scale;
        expect(size).toBeGreaterThanOrEqual(2.2);
        expect(size).toBeLessThanOrEqual(3.8);
      }
    }
  });

  it('one dot shows at 200 ms in the middle, opens into three by 400 ms, then turns', () => {
    expect(dotAt(0, 0).opacity).toBe(0);
    expect(dotAt(0, ORBIT.in).x).toBeCloseTo(0);
    expect(dotAt(2, ORBIT.in).x).toBeCloseTo(0);
    const open = ORBIT.in + ORBIT.split;
    expect([0, 1, 2].map((dot) => Math.round(dotAt(dot, open).x * 10) / 10).sort((a, b) => a - b)).toEqual([-6.5, 0, 6.5]);
    expect(dotAt(1, open + ORBIT.step / 2).x).not.toBeCloseTo(dotAt(1, open).x);
  });

  it('is never endless: after the cap it rests where it began', () => {
    expect(ORBIT_TOTAL_MS).toBeLessThanOrEqual(46_000);
    expect(dotAt(0, ORBIT_TOTAL_MS + 10_000)).toEqual(dotAt(0, ORBIT_TOTAL_MS));
  });

  it('the dance of the web ends where it began', () => {
    const frames = orbitFrames(1);
    expect(frames.at(-1)).toEqual(frames[0]);
  });

  it('the word comes 300 ms after the dot and rises 4 dp in 200 ms', () => {
    expect(typingWordAt(ORBIT.in + 299).opacity).toBe(0);
    expect(typingWordAt(ORBIT.in + ORBIT.wordDelay + ORBIT.word).opacity).toBe(1);
    expect(typingWordAt(ORBIT.in + ORBIT.wordDelay).riseDp).toBe(ORBIT.rise);
    expect(typingWordAt(ORBIT.in + ORBIT.wordDelay + ORBIT.word).riseDp).toBe(0);
  });
});

describe('who shows at the end of the conversation', () => {
  it('up to three faces, in the order they started', () => {
    expect(typingFaces(['a', 'b', 'c', 'd'])).toEqual(['a', 'b', 'c']);
    expect(typingFaces([])).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { LIVE_BARS, lightLayerAt, liveBarScale, nextLight, pushLevel, voiceLevelOf, type LightState } from './voiceLight.js';

const DARK: LightState = { level: 0, shown: 0 };
const after = (from: LightState, voice: number, ms: number, step: number, on = true) => {
  let now = from;
  for (let at = 0; at < ms; at += step) now = nextLight(now, voice, on, step);
  return now;
};

describe('the light of the voice (José 17/12)', () => {
  it('silence is zero, a loud voice fills it, and a reading that is not a number is silence', () => {
    expect([voiceLevelOf(-100), voiceLevelOf(-50), voiceLevelOf(-31), voiceLevelOf(-12), voiceLevelOf(0), voiceLevelOf(Number.NaN)]).toEqual([0, 0, 0.5, 1, 1, 0]);
  });

  it('goes up with the voice faster than it comes down', () => {
    const up = after(DARK, 1, 200, 20).level;
    const down = 1 - after({ level: 1, shown: 1 }, 0, 200, 20).level;
    expect(up).toBeGreaterThan(0.95);
    expect(down).toBeLessThan(0.65);
  });

  it('is the same light on a screen of 60 and of 120 frames', () => {
    expect(after(DARK, 0.8, 200, 10).level).toBeCloseTo(after(DARK, 0.8, 200, 20).level, 6);
  });

  it('stays low but on in silence, and goes out at the end', () => {
    const quiet = after(DARK, 0, 1500, 20);
    expect(lightLayerAt('wide', quiet)).toMatchObject({ opacity: expect.closeTo(0.42, 1), scaleY: expect.closeTo(0.39, 1) });
    expect(lightLayerAt('wide', after(quiet, 0, 2000, 20, false)).opacity).toBeLessThan(0.01);
  });

  it('reduced motion: still while on, whatever the voice does', () => {
    expect([nextLight(DARK, 1, true, 16, true), nextLight(DARK, 0, true, 16, true), nextLight(DARK, 1, false, 16, true)]).toEqual([{ level: 0.35, shown: 1 }, { level: 0.35, shown: 1 }, DARK]);
  });

  it('the live wave keeps its last bars, and silence still draws one', () => {
    const bars = Array.from({ length: LIVE_BARS + 5 }, (_, index) => index).reduce<number[]>(pushLevel, []);
    expect([bars.length, bars[0], bars.at(-1)]).toEqual([LIVE_BARS, 5, LIVE_BARS + 4]);
    expect([liveBarScale(0), liveBarScale(1)]).toEqual([0.1, 1]);
  });
});

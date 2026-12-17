import { describe, expect, it } from 'vitest';
import { LOGO } from './marca.js';
import { bootMark, hopPieceOf, LOOP_STOPS, markAnimations, markFeedback, markKeyframes, markTimeline, splashMorph } from './markMotion.js';

/** José 17/12/2026: the two pieces come in, fit and, while one waits, part, turn and fit again. */
describe('markTimeline', () => {
  it('they fit in under a second and then the wait starts', () => {
    const { enter, loop, drawnMs } = markTimeline({ reducedMotion: false });
    expect(drawnMs).toBeLessThan(1000);
    expect(loop.delay).toBe(enter.ms);
  });

  it('the wait is finite: at most a minute', () => {
    const { loop } = markTimeline({ reducedMotion: false });
    expect(Number.isFinite(loop.cycles)).toBe(true);
    expect(loop.cycles * loop.ms).toBeLessThanOrEqual(60_000);
  });

  it('each turn ends as it began, together and upright: the next one does not jump', () => {
    for (const stops of Object.values(LOOP_STOPS)) {
      expect(stops.at).toHaveLength(stops.value.length);
      expect([...stops.at]).toEqual([...stops.at].sort((one, other) => one - other));
    }
    expect([LOOP_STOPS.apart.value[0], LOOP_STOPS.apart.value.at(-1)]).toEqual([0, 0]);
    expect(LOOP_STOPS.turn.value.at(-1)! % 360).toBe(0);
  });

  it('with reduced motion nothing moves', () => {
    const timeline = markTimeline({ reducedMotion: true });
    expect([timeline.drawnMs, timeline.loop.cycles]).toEqual([0, 0]);
    expect(markAnimations(timeline, { enters: true, waits: true })).toEqual({ piece: '', turn: '' });
  });
});

describe('the page before its script (José 17/12: almost two seconds of a still icon)', () => {
  const boot = bootMark({ light: '#f3f3f5', dark: '#000000' });

  it('has both pieces, their keyframes and the two modes, and nothing endless', () => {
    for (const piece of LOGO.pieces) expect(boot.html).toContain(piece);
    for (const name of ['obrix-enter', 'obrix-part', 'obrix-turn']) expect(markKeyframes()).toContain(`@keyframes ${name}`);
    expect(boot.css).toContain('.dark .obrix-boot');
    expect(boot.css).toContain('prefers-reduced-motion');
    expect(boot.css).not.toContain('infinite');
  });

  it('what React draws goes on from where the page was', () => {
    const { turn } = markAnimations(markTimeline({ reducedMotion: false }), { enters: true, waits: true, startedMs: 1700 });
    expect(turn).toContain('ease-in-out -1100ms');
  });
});

describe('splashMorph', () => {
  it('starts as the round icon of the native splash and ends as the tile, without a jump', () => {
    const morph = splashMorph({ reducedMotion: false });
    expect(morph.fromRadius).toBe(LOGO.viewBox / 2);
    expect(morph.toRadius).toBe(LOGO.tileRadius);
    expect(morph.ms).toBeGreaterThan(0);
  });

  it('with reduced motion it is the tile at once', () => {
    expect(splashMorph({ reducedMotion: true }).ms).toBe(0);
  });
});

/**
 * The way in (José 16/12/2026, prototype `out_o9/v9`): the mark answers the person. Two waves when it
 * is drawn, a piece that jumps per digit and a shake on a wrong code.
 */
describe('markFeedback', () => {
  const moving = markFeedback({ reducedMotion: false });

  it('lets two waves go once the logo is drawn, and they fade out by themselves', () => {
    const { drawnMs } = markTimeline({ reducedMotion: false });
    expect(moving.waves).toHaveLength(2);
    expect(moving.waves[0].delay).toBeGreaterThanOrEqual(drawnMs);
    expect(moving.waves[1].delay).toBeGreaterThan(moving.waves[0].delay);
    for (const wave of moving.waves) {
      expect(wave.toScale).toBeGreaterThan(wave.fromScale);
      expect(wave.delay + wave.ms).toBeLessThan(3000);
    }
  });

  it('the shake and the jump are short, and the shake ends where it started', () => {
    expect(moving.shake.offsets.at(-1)).toBe(0);
    expect(moving.shake.ms).toBeLessThan(500);
    expect(moving.hop.ms).toBeLessThan(500);
    expect(moving.hop.scale).toBeGreaterThan(1);
  });

  it('with reduced motion there is nothing to play', () => {
    const still = markFeedback({ reducedMotion: true });
    expect(still.waves).toEqual([]);
    expect([still.hop.ms, still.shake.ms, still.pair.ms, still.cells.ms]).toEqual([0, 0, 0, 0]);
  });
});

describe('hopPieceOf', () => {
  it('each digit jumps one piece and then the other', () => {
    expect([1, 2, 3, 4].map((digits, index) => hopPieceOf({ before: index, digits }))).toEqual([0, 1, 0, 1]);
  });

  it('erasing, an empty code or the same code jump nothing', () => {
    expect(hopPieceOf({ before: 3, digits: 2 })).toBeNull();
    expect(hopPieceOf({ before: 1, digits: 0 })).toBeNull();
    expect(hopPieceOf({ before: 2, digits: 2 })).toBeNull();
  });
});

describe('claimOpeningDraw', () => {
  it('the header mark draws once per page load or app start; every later header is static', async () => {
    const { claimOpeningDraw, resetOpeningDrawForTests } = await import('./markMotion.js');
    resetOpeningDrawForTests();
    expect(claimOpeningDraw()).toBe(true);
    expect(claimOpeningDraw()).toBe(false);
    expect(claimOpeningDraw()).toBe(false);
  });
});

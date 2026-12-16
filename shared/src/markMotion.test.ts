import { describe, expect, it } from 'vitest';
import { LOGO } from './marca.js';
import { MARK_STROKE, blockOutlines, hopBlockOf, markFeedback, markTimeline, splashMorph } from './markMotion.js';

/**
 * The Obrix mark drawing itself (José 15/12/2026, like Kasalia's): the three
 * blocks are traced, then filled, then the accent block appears. One timeline
 * for the web (CSS) and the APK (Reanimated), so both move the same.
 */
describe('blockOutlines', () => {
  it('one outline per plain block, in reading order', () => {
    const outlines = blockOutlines();
    expect(outlines).toHaveLength(LOGO.blocks.length);
    outlines.forEach((outline, index) => {
      const [x, y] = LOGO.blocks[index];
      expect(outline.d.startsWith(`M${x + MARK_STROKE / 2} ${y + MARK_STROKE / 2}`)).toBe(true);
    });
  });

  it('the stroke stays inside the block: the finished drawing is the static logo, not a bigger one', () => {
    const [outline] = blockOutlines();
    const numbers = outline.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const xs = numbers.filter((_, index) => index % 2 === 0);
    const [x] = LOGO.blocks[0];
    expect(Math.min(...xs) - MARK_STROKE / 2).toBe(x);
    expect(Math.max(...xs) + MARK_STROKE / 2).toBe(x + LOGO.block);
  });

  it('knows its own length, which the dash animation needs (react-native-svg has no pathLength)', () => {
    for (const outline of blockOutlines()) expect(outline.length).toBe(4 * (LOGO.block - MARK_STROKE));
  });
});

describe('markTimeline', () => {
  it('traces the blocks one after the other, then fills each one, then shows the accent last', () => {
    const { blocks, accent } = markTimeline({ reducedMotion: false });
    for (let index = 1; index < blocks.length; index++) expect(blocks[index].drawDelay).toBeGreaterThan(blocks[index - 1].drawDelay);
    for (const block of blocks) expect(block.fillDelay).toBeGreaterThan(block.drawDelay);
    const lastTraced = Math.max(...blocks.map((block) => block.drawDelay + block.drawMs));
    expect(accent.delay).toBeGreaterThanOrEqual(lastTraced);
    expect(accent.fromScale).toBeLessThan(1);
  });

  it('is finite and short: the drawing ends in under 1.5 s and the waiting pulse stops by itself', () => {
    const { drawnMs, pulse } = markTimeline({ reducedMotion: false });
    expect(drawnMs).toBeLessThan(1500);
    expect(pulse.cycles).toBeGreaterThan(0);
    expect(pulse.cycles).toBeLessThanOrEqual(3);
    expect(pulse.minOpacity).toBeGreaterThan(0.4);
  });

  it('with reduced motion nothing moves: the logo is there from the first frame', () => {
    const { blocks, accent, pulse, drawnMs } = markTimeline({ reducedMotion: true });
    for (const block of blocks) expect([block.drawDelay, block.drawMs, block.fillDelay, block.fillMs]).toEqual([0, 0, 0, 0]);
    expect([accent.delay, accent.ms, accent.fromScale]).toEqual([0, 0, 1]);
    expect(pulse.cycles).toBe(0);
    expect(drawnMs).toBe(0);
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
 * is drawn, a block that jumps per digit, the blocks as the loading sign and a shake on a wrong code.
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

  it('while it validates, each of the four blocks takes its turn inside one cycle', () => {
    const { busy } = moving;
    expect(busy.delays).toHaveLength(LOGO.blocks.length + 1);
    expect(new Set(busy.delays).size).toBe(busy.delays.length);
    for (const delay of busy.delays) expect(delay).toBeLessThan(busy.ms);
  });

  it('the loading sign is capped: a request that never answers does not leave a loop alive', () => {
    const { busy } = moving;
    expect(Number.isFinite(busy.cycles)).toBe(true);
    expect(busy.cycles * busy.ms).toBeLessThanOrEqual(60_000);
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
    expect(still.busy.cycles).toBe(0);
    expect([still.hop.ms, still.shake.ms, still.pair.ms, still.cells.ms]).toEqual([0, 0, 0, 0]);
  });
});

describe('hopBlockOf', () => {
  it('each digit jumps the next block, the accent on the fourth, and then starts over', () => {
    expect([1, 2, 3, 4, 5, 6].map((digits, index) => hopBlockOf({ before: index, digits }))).toEqual([0, 1, 2, 3, 0, 1]);
  });

  it('erasing, an empty code or the same code jump nothing', () => {
    expect(hopBlockOf({ before: 3, digits: 2 })).toBeNull();
    expect(hopBlockOf({ before: 1, digits: 0 })).toBeNull();
    expect(hopBlockOf({ before: 2, digits: 2 })).toBeNull();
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

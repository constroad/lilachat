import { describe, expect, it } from 'vitest';
import { LOGO } from './marca.js';
import { MARK_STROKE, blockOutlines, markTimeline, splashMorph } from './markMotion.js';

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

describe('claimOpeningDraw', () => {
  it('the header mark draws once per page load or app start; every later header is static', async () => {
    const { claimOpeningDraw, resetOpeningDrawForTests } = await import('./markMotion.js');
    resetOpeningDrawForTests();
    expect(claimOpeningDraw()).toBe(true);
    expect(claimOpeningDraw()).toBe(false);
    expect(claimOpeningDraw()).toBe(false);
  });
});

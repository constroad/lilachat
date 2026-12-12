import { describe, expect, it } from 'vitest';
import { MAX_HIDDEN_MS, MAX_SETTLING_MS, RevealWhenSettled, SETTLE_MS } from './revealWhenSettled';

/**
 * José, 21/10: «otra vez estoy viendo el salto al abrir los chats». The list was
 * shown after its first layout while FlashList was still measuring the rows
 * above (content 1761 → 3157 px), and the position correction showed on screen.
 */
describe('RevealWhenSettled', () => {
  it('waits for the first layout, then for the height to stay still', () => {
    const reveal = new RevealWhenSettled(0);
    expect(reveal.check(100)).toBe('wait');
    reveal.load(200);
    reveal.size(1761, 210);
    expect(reveal.check(210 + SETTLE_MS - 1)).toBe('wait');
    reveal.size(3157, 300);
    expect(reveal.check(300 + SETTLE_MS - 1)).toBe('wait');
    expect(reveal.check(300 + SETTLE_MS)).toBe('reveal');
  });

  it('the quiet time counts from the first layout: heights measured before it are estimates (José 12/12)', () => {
    // Emulator, #planta: 4044 px measured, the layout 400 ms later, then the real 4938 px. Shown at the layout, the cards jumped on screen.
    const reveal = new RevealWhenSettled(0);
    reveal.size(4044, 100);
    reveal.load(500);
    expect(reveal.check(500 + SETTLE_MS - 1)).toBe('wait');
    reveal.size(4938, 510);
    expect(reveal.check(510 + SETTLE_MS - 1)).toBe('wait');
    expect(reveal.check(510 + SETTLE_MS)).toBe('reveal');
  });

  it('places and shows once: once shown, a late size or a timer does not move it again', () => {
    const reveal = new RevealWhenSettled(0);
    reveal.load(10);
    expect(reveal.check(10 + SETTLE_MS)).toBe('reveal');
    reveal.shown();
    reveal.size(5000, 200);
    expect(reveal.check(400)).toBe('done');
    expect(reveal.check(MAX_HIDDEN_MS)).toBe('done');
  });

  it('the same height again does not restart the wait', () => {
    const reveal = new RevealWhenSettled(0);
    reveal.load(100);
    reveal.size(3157, 110);
    reveal.size(3157, 200);
    expect(reveal.check(110 + SETTLE_MS)).toBe('reveal');
  });

  it('never stays hidden: without a layout up to its cap, after it up to the settling cap', () => {
    const reveal = new RevealWhenSettled(0);
    expect(reveal.check(MAX_HIDDEN_MS - 1)).toBe('wait');
    expect(reveal.check(MAX_HIDDEN_MS)).toBe('reveal');
    const growing = new RevealWhenSettled(0);
    growing.load(10);
    for (let t = 20; t < 10 + MAX_SETTLING_MS; t += 50) growing.size(t, t);
    expect(growing.check(10 + MAX_SETTLING_MS - 1)).toBe('wait');
    expect(growing.check(10 + MAX_SETTLING_MS)).toBe('reveal');
  });

  it('a slow first layout still waits for its heights (cold, emulator 12/12: the layout came at 1 s)', () => {
    const reveal = new RevealWhenSettled(0);
    reveal.size(2365, 320);
    reveal.load(990);
    expect(reveal.check(1035)).toBe('wait');
    reveal.size(4128, 1045);
    expect(reveal.check(1045 + SETTLE_MS)).toBe('reveal');
  });
});

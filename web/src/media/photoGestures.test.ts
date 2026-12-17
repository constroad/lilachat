import { describe, expect, it } from 'vitest';
import { closesWith, doubleTapped, fadeOf, insideOf, isZoomed, pinched, pulled, turnWith, WHOLE } from './photoGestures';

const SIZE = { width: 384, height: 600 };
const BOTH = { before: true, after: true };

describe('a photo under the fingers', () => {
  it('opening two fingers brings closer the spot between them, and it stays there', () => {
    const view = pinched({ view: WHOLE, middle: { x: 50, y: -80 }, distance: 100 }, { middle: { x: 50, y: -80 }, distance: 200 }, SIZE);
    expect(view).toEqual({ zoom: 2, x: -50, y: 80 });
  });
  it('never smaller than the screen nor over 4 times', () => {
    const start = { view: WHOLE, middle: { x: 0, y: 0 }, distance: 100 };
    expect(pinched(start, { middle: { x: 0, y: 0 }, distance: 20 }, SIZE).zoom).toBe(1);
    expect(pinched(start, { middle: { x: 0, y: 0 }, distance: 900 }, SIZE).zoom).toBe(4);
  });
  it('two taps go closer to that spot; two more, back to the whole photo', () => {
    const near = doubleTapped(WHOLE, { x: 100, y: 0 }, SIZE);
    expect(near).toMatchObject({ zoom: 2.5, x: -150 });
    expect(isZoomed(near)).toBe(true);
    expect(doubleTapped(near, { x: 0, y: 0 }, SIZE)).toEqual(WHOLE);
  });
  it('zoomed, it moves until its edge and no further', () => {
    expect(insideOf({ zoom: 2, x: 900, y: -900 }, SIZE)).toEqual({ zoom: 2, x: 192, y: -300 });
  });
  it('up or down closes it, far or fast', () => {
    expect([closesWith(60, 200), closesWith(-160, 0), closesWith(40, 1300)]).toEqual([false, true, true]);
    expect([fadeOf(0), fadeOf(300), fadeOf(-900)]).toEqual([1, 0.5, 0]);
  });
  it('sideways passes to the next one, unless there is none or it came back', () => {
    expect(turnWith(-150, 0, 384, BOTH)).toBe(1);
    expect(turnWith(40, 600, 384, BOTH)).toBe(-1);
    expect(turnWith(-40, 600, 384, BOTH)).toBe(0);
    expect(turnWith(-200, -900, 384, { before: true, after: false })).toBe(0);
    expect(pulled(-90, { before: true, after: false })).toBe(-30);
  });
});

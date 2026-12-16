import { describe, expect, it } from 'vitest';
import { awayFromEnd, END_GAP_PX, followsTheEnd, INTENT_WINDOW_MS, keyDirection, ScrollIntent, wheelDirection } from './listFollow';

describe('followsTheEnd', () => {
  it('going up a little from the end lets go at once (José 10/12: the list jumped back down)', () => {
    expect(followsTheEnd({ gap: 30, following: true, intent: 'up' })).toBe(false);
    expect(followsTheEnd({ gap: 0, following: true, intent: 'up' })).toBe(false);
  });

  it('near the end without a gesture, a person reading there is not pulled back', () => {
    expect(followsTheEnd({ gap: 30, following: false, intent: null })).toBe(false);
  });

  it('coming down near the end follows it again', () => {
    expect(followsTheEnd({ gap: 120, following: false, intent: 'down' })).toBe(true);
  });

  it('reaching the very end follows it, whoever moved the list', () => {
    expect(followsTheEnd({ gap: END_GAP_PX, following: false, intent: null })).toBe(true);
    expect(followsTheEnd({ gap: 0, following: false, intent: 'drag' })).toBe(true);
  });

  it('a photo that loads moves the end away: without a gesture it keeps following (E2E, 19/10)', () => {
    expect(followsTheEnd({ gap: 400, following: true, intent: null })).toBe(true);
  });

  it('dragging the scrollbar away from the end lets go', () => {
    expect(followsTheEnd({ gap: 30, following: true, intent: 'drag' })).toBe(false);
  });

  it('coming down far from the end changes nothing', () => {
    expect(followsTheEnd({ gap: 900, following: false, intent: 'down' })).toBe(false);
    expect(followsTheEnd({ gap: 900, following: true, intent: 'down' })).toBe(true);
  });
});

describe('awayFromEnd', () => {
  it('let go but at the end: nothing to go down to (José 16/12)', () => {
    expect(awayFromEnd({ gap: END_GAP_PX, following: false, inWindow: false })).toBe(false);
    // The last message whole on screen, only the list's own padding is left (E2E, after the pinned strip).
    expect(awayFromEnd({ gap: 9.5, following: false, inWindow: false })).toBe(false);
    expect(awayFromEnd({ gap: 300, following: false, inWindow: false })).toBe(true);
  });

  it('following the end, a photo that grows does not bring the arrow', () => {
    expect(awayFromEnd({ gap: 400, following: true, inWindow: false })).toBe(false);
  });

  it('in a window around an old message the conversation always goes on below', () => {
    expect(awayFromEnd({ gap: 0, following: false, inWindow: true })).toBe(true);
  });
});

describe('ScrollIntent', () => {
  it('a gesture counts for a moment and then expires', () => {
    let now = 1000;
    const intent = new ScrollIntent(() => now);
    expect(intent.current()).toBeNull();
    intent.note('up');
    expect(intent.current()).toBe('up');
    now += INTENT_WINDOW_MS;
    expect(intent.current()).toBeNull();
  });

  it('a finger moving down the screen goes up the conversation', () => {
    const intent = new ScrollIntent(() => 0);
    intent.touchStart(100);
    intent.touchMove(140);
    expect(intent.current()).toBe('up');
    intent.touchMove(90);
    expect(intent.current()).toBe('down');
  });

  it('a touch that does not move says nothing', () => {
    const intent = new ScrollIntent(() => 0);
    intent.touchStart(100);
    intent.touchMove(100);
    expect(intent.current()).toBeNull();
  });
});

describe('what each gesture means', () => {
  it('the wheel: up, down, and nothing for a sideways move or a zoom', () => {
    expect(wheelDirection({ deltaY: -3, ctrlKey: false })).toBe('up');
    expect(wheelDirection({ deltaY: 3, ctrlKey: false })).toBe('down');
    expect(wheelDirection({ deltaY: 0, ctrlKey: false })).toBeNull();
    expect(wheelDirection({ deltaY: -3, ctrlKey: true })).toBeNull();
  });

  it('the keys that scroll, and only those', () => {
    expect(keyDirection({ key: 'PageUp', shiftKey: false })).toBe('up');
    expect(keyDirection({ key: 'End', shiftKey: false })).toBe('down');
    expect(keyDirection({ key: ' ', shiftKey: false })).toBe('down');
    expect(keyDirection({ key: ' ', shiftKey: true })).toBe('up');
    expect(keyDirection({ key: 'a', shiftKey: false })).toBeNull();
  });
});

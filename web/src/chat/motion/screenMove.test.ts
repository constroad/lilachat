import { afterEach, describe, expect, it, vi } from 'vitest';
import { moveScreen, screenMoveOf, screensMoveTogether } from './screenMove';

const PHONE = 390;
const DESK = 1440;

describe('screenMoveOf', () => {
  it('on a phone a chat opens over the list and goes back to it', () => {
    expect(screenMoveOf(null, 'a', PHONE)).toBe('open');
    expect(screenMoveOf('a', null, PHONE)).toBe('back');
  });
  it('one chat to another, or a computer with both panels, does not move', () => {
    expect(screenMoveOf('a', 'b', PHONE)).toBeNull();
    expect(screenMoveOf(null, 'a', DESK)).toBeNull();
  });
});

describe('moveScreen', () => {
  afterEach(() => {
    delete (document as { startViewTransition?: unknown }).startViewTransition;
  });

  it('a browser that cannot move both screens just changes', () => {
    const update = vi.fn();
    moveScreen('open', update);
    expect(update).toHaveBeenCalledOnce();
    expect(screensMoveTogether()).toBe(false);
  });

  it('says which way while it moves, and nothing once it ends', async () => {
    let end = () => undefined as void;
    const finished = new Promise<void>((resolve) => (end = resolve));
    const update = vi.fn();
    Object.assign(document, { startViewTransition: (run: () => void) => (run(), { finished }) });
    moveScreen('back', update);
    expect(update).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset.screenMove).toBe('back');
    end();
    await finished;
    await Promise.resolve();
    expect(screensMoveTogether()).toBe(false);
  });
});

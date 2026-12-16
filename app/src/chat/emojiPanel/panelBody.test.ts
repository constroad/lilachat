import { describe, expect, it, vi } from 'vitest';
import { createPanelBody } from './panelBody';

/** A panel that opens and closes by hand, and a clock that only moves when told. */
function setup() {
  let open = false;
  const listeners = new Set<() => void>();
  const frames: (() => void)[] = [];
  const timers = new Map<number, () => void>();
  let nextTimer = 1;
  const body = createPanelBody({
    isOpen: () => open,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    nextFrame: (run) => frames.push(run),
    later: (run) => {
      timers.set(nextTimer, run);
      return nextTimer++;
    },
    cancel: (timer) => timers.delete(timer as number),
  });
  return {
    body,
    set: (next: boolean) => {
      open = next;
      listeners.forEach((listener) => listener());
    },
    frame: () => frames.splice(0).forEach((run) => run()),
    slideOutDone: () => {
      const due = [...timers.values()];
      timers.clear();
      due.forEach((run) => run());
    },
  };
}

/**
 * 16/12/2026: entering a chat built the Stickers grid hidden (227 → 366 MB on
 * the emulator) and closing the panel kept it (514 MB). The grid lives only
 * while the panel is on screen.
 */
describe('createPanelBody', () => {
  it('is not there when the chat opens: nothing is built until the panel opens', () => {
    const { body, frame, slideOutDone } = setup();
    frame();
    slideOutDone();
    expect(body.mounted()).toBe(false);
  });

  it('mounts one frame after opening, so the panel starts to rise first', () => {
    const { body, set, frame } = setup();
    set(true);
    expect(body.mounted()).toBe(false);
    frame();
    expect(body.mounted()).toBe(true);
  });

  it('stays while the panel slides out and goes when it is gone', () => {
    const { body, set, frame, slideOutDone } = setup();
    set(true);
    frame();
    set(false);
    expect(body.mounted()).toBe(true);
    slideOutDone();
    expect(body.mounted()).toBe(false);
  });

  it('reopening while it slides out keeps the same grid', () => {
    const { body, set, frame, slideOutDone } = setup();
    const changes = vi.fn();
    set(true);
    frame();
    body.subscribe(changes);
    set(false);
    set(true);
    frame();
    slideOutDone();
    expect(body.mounted()).toBe(true);
    expect(changes).not.toHaveBeenCalled();
  });

  it('a panel closed before its first frame builds nothing', () => {
    const { body, set, frame } = setup();
    set(true);
    set(false);
    frame();
    expect(body.mounted()).toBe(false);
  });
});

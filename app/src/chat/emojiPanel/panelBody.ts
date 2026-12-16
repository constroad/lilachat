/**
 * When the grid of the emoji panel exists (José, 16/12/2026). It was built
 * hidden 1.2 s after entering a chat and kept: on «Stickers» every animated
 * sticker was decoding behind the conversation. Now it mounts one frame after
 * the panel starts to rise and goes once it has slid out. PURE: the panel's
 * state and the clock come from outside (`usePanelBodyMounted`).
 */
export type PanelBody = { mounted: () => boolean; subscribe: (listener: () => void) => () => void };

export function createPanelBody(deps: {
  isOpen: () => boolean;
  subscribe: (listener: () => void) => unknown;
  nextFrame: (run: () => void) => unknown;
  /** Runs once the panel has slid out; returns what `cancel` takes. */
  later: (run: () => void) => unknown;
  cancel: (timer: unknown) => void;
}): PanelBody {
  let mounted = false;
  let leaving: unknown = null;
  const listeners = new Set<() => void>();
  const set = (next: boolean) => {
    if (mounted === next) return;
    mounted = next;
    listeners.forEach((listener) => listener());
  };
  deps.subscribe(() => {
    if (leaving !== null) deps.cancel(leaving);
    leaving = null;
    if (deps.isOpen()) {
      deps.nextFrame(() => {
        if (deps.isOpen()) set(true);
      });
      return;
    }
    leaving = deps.later(() => {
      leaving = null;
      set(false);
    });
  });
  return {
    mounted: () => mounted,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

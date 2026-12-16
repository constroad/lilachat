/**
 * What an open form holds while its screen is rebuilt (José 16/12): turning the phone moves the chat from the stack to
 * the pane beside the list, so everything in it is mounted again, and what was written was lost. In memory only: it
 * goes with the app, and past `ttlMs` it is not offered. PURE.
 */
export type Hold<T> = { keep: (key: string, value: T) => void; read: (key: string) => T | undefined; release: (key: string) => void };

/** The same 15 minutes the server keeps a form open. */
export const FORM_HOLD_MS = 15 * 60_000;

export function createHold<T>(ttlMs: number = FORM_HOLD_MS, now: () => number = Date.now): Hold<T> {
  const held = new Map<string, { value: T; at: number }>();
  return {
    keep: (key, value) => void held.set(key, { value, at: now() }),
    read: (key) => {
      const entry = held.get(key);
      if (entry && now() - entry.at > ttlMs) held.delete(key);
      return held.get(key)?.value;
    },
    release: (key) => void held.delete(key),
  };
}

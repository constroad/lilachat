/**
 * The side requests of a chat wait for its opening (José 14/12): pinned,
 * starred, hidden, scheduled, links, thread summaries and the app actions
 * went out at mount, ~12 at once, and competed with the page the opening
 * waits for. They go once the chat slid in; with no chat opening, at once.
 */
export const SIDE_REQUESTS_DELAY_MS = 300;

type Opening = { done: Promise<void>; release: () => void };
let current: Opening | null = null;

/** Called when a chat mounts; the returned function ends the opening early (unmount). */
export function beginChatOpening(): () => void {
  const previous = current;
  let release = () => undefined as void;
  const done = new Promise<void>((resolve) => (release = resolve));
  // Whoever waited on the previous opening waits on this one: one burst, after the newest chat.
  if (previous) void done.then(previous.release);
  const opening: Opening = { done, release };
  current = opening;
  const timer = setTimeout(end, SIDE_REQUESTS_DELAY_MS);
  function end(): void {
    clearTimeout(timer);
    opening.release();
    if (current === opening) current = null;
  }
  return end;
}

/** Resolves when no chat is opening. */
export function afterChatOpening(): Promise<void> {
  return current ? current.done : Promise.resolve();
}

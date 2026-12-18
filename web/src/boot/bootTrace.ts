import { WEB_BUILD } from '../ui/webVersion';

/**
 * How the app opened, on the phone that opened it (José 17/12: the PWA took 40 s to show the chats and nothing
 * said where). Times since the page started, first time each thing happened. Sent once, only when the chats
 * took over 5 s, as one line of the server's log: no names, no messages, no device. Without a session too: a
 * session that does not renew is the slow case itself.
 */
export type BootMark =
  | 'renewal-asked'
  | 'renewal-ok'
  | 'renewal-failed'
  | 'base-disk'
  | 'base-memory'
  | 'socket'
  | 'list-fetched'
  | 'list-failed'
  | 'list-saved'
  | 'rows'
  | 'space-list'
  | 'messages'
  | 'messages-saved'
  | 'hidden'
  | 'visible';

export const BOOT_MARKS: readonly BootMark[] = ['renewal-asked', 'renewal-ok', 'renewal-failed', 'base-disk', 'base-memory', 'socket', 'list-fetched', 'list-failed', 'list-saved', 'rows', 'space-list', 'messages', 'messages-saved', 'hidden', 'visible'];
/** Under this the opening was fine and nothing is sent. */
export const SLOW_BOOT_MS = 5_000;
/** Without chats by then, what there is goes anyway. */
const GIVE_UP_MS = 90_000;

const marks = new Map<BootMark, number>();
let sent = false;

export function markBoot(mark: BootMark): void {
  if (!marks.has(mark)) marks.set(mark, Math.round(performance.now()));
}

/** What goes to the server, or `null` when the opening was quick (or it was already sent). PURE over its input. */
export function bootReport(seen: ReadonlyMap<BootMark, number>, now: number): Record<string, number> | null {
  const rows = seen.get('rows');
  if ((rows ?? now) <= SLOW_BOOT_MS) return null;
  if (rows === undefined && now < GIVE_UP_MS) return null;
  return Object.fromEntries([...seen].sort((a, b) => a[1] - b[1]));
}

/** Called when the chats show, and once more when the wait gives up. `linked`: a browser linked by QR. */
export function sendBootTrace(linked: boolean): void {
  if (sent) return;
  const report = bootReport(marks, Math.round(performance.now()));
  if (!report) {
    if (marks.has('rows')) sent = true;
    return;
  }
  sent = true;
  postTrace(report, linked);
  // What comes after the chats (the base's write, a space's list, a chat's messages) goes once more, later (17/12).
  setTimeout(() => postTrace(Object.fromEntries([...marks].sort((a, b) => a[1] - b[1])), linked), LATE_TRACE_MS);
}

/** The second line of a slow opening, with every mark seen by then. */
export const LATE_TRACE_MS = 30_000;

function postTrace(report: Record<string, number>, linked: boolean): void {
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const body = JSON.stringify({ marks: report, standalone, build: WEB_BUILD.commit, linked });
  void fetch('/api/boot-trace', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => markBoot(document.visibilityState === 'visible' ? 'visible' : 'hidden'));
}

/** Tests start over. */
export function forgetBootTrace(): void {
  marks.clear();
  sent = false;
}
export const GIVE_UP_BOOT_MS = GIVE_UP_MS;

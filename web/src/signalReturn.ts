import { rescueUploads } from '@lilachat/shared';

/**
 * The network is back (José 17/12): the browser says so, or the socket connects again, which also covers a wifi that
 * had no internet and the page coming back to front. Uploads left hanging are cut and whoever waits goes now.
 */
const listeners = new Set<() => void>();
export const onSignalReturn = (listener: () => void): (() => void) => (listeners.add(listener), () => void listeners.delete(listener));
export function signalReturned(): void {
  rescueUploads();
  listeners.forEach((listener) => listener());
}
if (typeof window !== 'undefined') window.addEventListener('online', signalReturned);

const WHOLE_FILE_MS = 10 * 60_000;
/** Any file waits at least this long for its answer. */
const ANSWER_FLOOR_MS = 30_000;
/** The slowest network still worth waiting for: ~160 kbps. */
const SLOWEST_BYTES_PER_MS = 20;

/**
 * How long a body may take before it is cut: half a minute plus what it needs at the slowest network, never past the
 * ceiling. Test 22/12: the first photo after a quiet while hung on a stale connection for minutes («Subiendo…»); cut,
 * it is sent again with its same key on a fresh one.
 */
export function uploadDeadlineMs(body: RequestInit['body']): number {
  const bytes = body instanceof FormData ? [...body.values()].reduce((sum, value) => sum + (typeof value === 'string' ? value.length : value.size), 0) : body instanceof Blob ? body.size : 0;
  return Math.min(WHOLE_FILE_MS, ANSWER_FLOOR_MS + bytes / SLOWEST_BYTES_PER_MS);
}

/** A whole file by `fetch`, which tells no progress: it ends when the browser says there is no network, or at its deadline. */
export async function fetchUpload(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const cut = () => controller.abort();
  const timer = setTimeout(cut, uploadDeadlineMs(init.body));
  window.addEventListener('offline', cut);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const body = await response.text();
    return new Response(body || null, { status: response.status, headers: response.headers });
  } finally {
    clearTimeout(timer);
    window.removeEventListener('offline', cut);
  }
}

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
/** A whole file by `fetch`, which tells no progress: it ends when the browser says there is no network, or at its ceiling. */
export async function fetchUpload(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const cut = () => controller.abort();
  const timer = setTimeout(cut, WHOLE_FILE_MS);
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

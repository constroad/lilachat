import { mimeOf, type ViewableFile } from '@lilachat/shared';

/** A kept picture answers from the service worker at once; past this the browser does not have it. */
export const OFFLINE_PROBE_MS = 3000;

/**
 * Whether this browser can still show a Drive file without a connection (José 30/12): a photo seen before, which the
 * service worker keeps (`obrix-drive-pictures`). A PDF, a video or anything else is read from Portal each time.
 */
export function opensOffline(file: ViewableFile): Promise<boolean> {
  if (!mimeOf(file).startsWith('image/')) return Promise.resolve(false);
  return new Promise((resolve) => {
    const probe = new Image();
    const finish = (opens: boolean) => {
      clearTimeout(timer);
      probe.onload = null;
      probe.onerror = null;
      resolve(opens);
    };
    const timer = setTimeout(() => finish(false), OFFLINE_PROBE_MS);
    probe.onload = () => finish(true);
    probe.onerror = () => finish(false);
    probe.src = file.url;
  });
}

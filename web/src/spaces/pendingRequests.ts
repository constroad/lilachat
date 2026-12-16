import { requestsNoticeTag } from '@lilachat/shared';

/**
 * `/solicitudes/<space>`: where the notice «Ana quiere unirse» leads on the web
 * (José 16/12). The space waits in this tab through the sign-in, then it opens
 * with its requests.
 */
const KEY = 'lilachat.pendingRequests';
const REQUESTS_PATH = /^\/solicitudes\/([a-f0-9]{24})\/?$/;

export function catchRequestsLink(location: Pick<Location, 'pathname'> = window.location, history: Pick<History, 'replaceState'> = window.history): string | null {
  const spaceId = REQUESTS_PATH.exec(location.pathname)?.[1];
  if (!spaceId) return null;
  try {
    sessionStorage.setItem(KEY, spaceId);
  } catch {
    // Without storage the app opens on its list: the row «Solicitudes» is there.
  }
  history.replaceState(null, '', '/');
  return spaceId;
}

export function peekPendingRequests(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function takePendingRequests(): string | null {
  const spaceId = peekPendingRequests();
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Read once is enough.
  }
  return spaceId;
}

/** The notice of a space with no more requests goes (answered here or on another device). Never throws. */
export async function clearRequestsNotice(spaceIds: readonly string[]): Promise<void> {
  if (spaceIds.length === 0) return;
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const shown = (await registration?.getNotifications?.()) ?? [];
    for (const notice of shown) if (spaceIds.some((id) => notice.tag === requestsNoticeTag(id))) notice.close();
  } catch {
    // No worker here, no notices to remove.
  }
}

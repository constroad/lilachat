/**
 * The phone's network came back (José 26/11, a site with patches of signal):
 * the socket reconnects NOW instead of waiting up to 30 s of socket.io's
 * backoff, and with it every queue drains (`alConectar`). PURE.
 */
export type NetworkReading = { isConnected?: boolean; isInternetReachable?: boolean | null };

/** Online = connected and not known to be without internet (`null` = not measured yet). */
export const isOnline = (reading: NetworkReading): boolean => reading.isConnected === true && reading.isInternetReachable !== false;

/**
 * The device has a link, whatever Android's own «validated» check says (José 18/12: wifi that fails Google's
 * probe reports `isInternetReachable: false` while our server answers). Only «no link» is no signal; the call has its own limit.
 */
export const hasLink = (reading: NetworkReading): boolean => reading.isConnected !== false;

/** Only the step from offline to online counts; the first reading is not a return. */
export function networkCameBack(before: boolean | null, now: NetworkReading): { online: boolean; cameBack: boolean } {
  const online = isOnline(now);
  return { online, cameBack: before === false && online };
}

/**
 * Who reconnects when the network returns: the app in front, or one in the back that still has uploads (José 26/12:
 * with the screen locked the photo waited until he unlocked, because only the app in front reconnected and the
 * queue's own retry is a JS timer, which Android does not run in the back).
 */
export const reconnectsOnReturn = (input: { active: boolean; pendingUploads: number }): boolean => input.active || input.pendingUploads > 0;

/** The once-per-session hydrator runs again on a reconnect, at most this often: a boot without signal left it empty. */
export const REHYDRATE_EVERY_MS = 10 * 60_000;
export const shouldRehydrate = (last: number | null, now: number): boolean => last === null || now - last >= REHYDRATE_EVERY_MS;

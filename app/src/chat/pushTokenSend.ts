/** Sent again after this long even if unchanged, in case the server lost its row. */
export const PUSH_TOKEN_RESEND_MS = 6 * 3_600_000;

const MINUTE_MS = 60_000;

export type SentPushToken = { token: string; jwt: string; at: number };

export type PushStatus =
  | { kind: 'sent' | 'failed'; at: number }
  /** `canAskAgain`: whether Android still shows its dialog, or only the phone settings can turn it on. */
  | { kind: 'denied'; at: number; canAskAgain: boolean }
  | { kind: 'refused'; at: number; status: number };

/** Each return to the app asks; only a new token, a new session or the wait being over reaches the server. */
export function pushTokenSendDue(last: SentPushToken | null, token: string, jwt: string, now: number): boolean {
  return !last || last.token !== token || last.jwt !== jwt || now - last.at >= PUSH_TOKEN_RESEND_MS;
}

/** The registration in one line of Diagnóstico: a mute phone says why without reading the database. */
export function pushStatusLine(status: PushStatus | null, now: number): string {
  if (!status) return 'Avisos: sin registrar todavía';
  if (status.kind === 'sent') return `Avisos: registrados hace ${Math.round((now - status.at) / MINUTE_MS)} min`;
  if (status.kind === 'denied') return 'Avisos: sin permiso en este teléfono';
  if (status.kind === 'refused') return `Avisos: el server no aceptó el registro (${status.status})`;
  return 'Avisos: no se pudo registrar';
}

/**
 * What to do with the notifications permission on each start and return (22/12). No «asked» flag of our own: it was
 * written before the dialog showed, so a dialog queued behind the contacts one and dropped, or a single «no», left the
 * phone mute for good. Android shows the dialog twice at most and then reports `canAskAgain: false`.
 */
export function notificationPermissionStep(permission: { granted: boolean; canAskAgain: boolean }): 'use' | 'ask' | 'none' {
  if (permission.granted) return 'use';
  return permission.canAskAgain ? 'ask' : 'none';
}

/**
 * One registration at a time (the dialog sends the app to the background, and its return must not queue a second
 * dialog), but per session: a call with a renewed JWT runs once the stale one ends, instead of reusing its 401 (E2E 22/12).
 */
export function onePerSession<T>(run: (jwt: string) => Promise<T>): (jwt: string) => Promise<T> {
  let current: { jwt: string; promise: Promise<T> } | null = null;
  return (jwt) => {
    if (current?.jwt === jwt) return current.promise;
    const previous: Promise<unknown> = current ? current.promise.catch(() => undefined) : Promise.resolve();
    const promise: Promise<T> = previous.then(() => run(jwt)).finally(() => {
      if (current?.promise === promise) current = null;
    });
    current = { jwt, promise };
    return promise;
  };
}

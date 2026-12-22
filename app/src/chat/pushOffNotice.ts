import type { PushStatus } from './pushTokenSend';

/**
 * The band that says this phone is mute (Nikole, 22/12/2026).
 *
 * The permission is asked once, on the first visit to the list, right after the contacts one. A «no» there (or a
 * phone without Google services) left the phone without notices for good, and nothing on screen said so: every
 * Android sign-in since 19/11 had no push token in the database. Now the list says it and offers the way back.
 */

/** «Ahora no» hides the band this long: a mute work chat is worth asking again, not every time the app opens. */
export const PUSH_OFF_SNOOZE_MS = 3 * 24 * 3_600_000;

export type PushOffNotice =
  /** `ask`: Android still shows its dialog. `settings`: it no longer does, only the phone settings turn it on. */
  | { kind: 'denied'; action: 'ask' | 'settings' }
  /** The phone gave no token (no Google services, no network at that moment): try again. */
  | { kind: 'failed'; action: 'retry' };

export function pushOffNoticeFor(status: PushStatus | null, snoozedUntil: number | null, now: number): PushOffNotice | null {
  if (!status || (snoozedUntil !== null && now < snoozedUntil)) return null;
  if (status.kind === 'denied') return { kind: 'denied', action: status.canAskAgain ? 'ask' : 'settings' };
  if (status.kind === 'failed') return { kind: 'failed', action: 'retry' };
  return null;
}

/** A mute phone is reported to LilaStore once per kind: each start would push its real errors out (15 per phone). */
export function pushReportDue(lastReported: string | null, status: PushStatus | null): boolean {
  if (!status || (status.kind !== 'denied' && status.kind !== 'failed')) return false;
  return lastReported !== status.kind;
}

export const PUSH_OFF_TEXT = {
  deniedTitle: 'Los avisos están apagados',
  deniedBody: 'No te enterarás de los mensajes nuevos con la app cerrada.',
  failedTitle: 'Este teléfono no recibe avisos',
  failedBody: 'No se pudieron activar los avisos de Obrix. Revisa tu conexión e inténtalo de nuevo.',
  ask: 'Activar',
  settings: 'Abrir ajustes',
  retry: 'Reintentar',
  later: 'Ahora no',
} as const;

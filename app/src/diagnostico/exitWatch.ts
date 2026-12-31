/**
 * What a frozen app cannot tell by itself (José 31/12: «Recorrer obra» froze, the app closed, and LilaStore showed
 * nothing). PURE: `diagnostico.ts` keeps the heartbeat on the phone and sends what these decide.
 *
 * - A stall of the JS thread this long is an ERROR, not only a timing: it is what she feels as «se congeló».
 * - A heartbeat saved every few seconds while the app is in front, marked clean when it goes to the background. Found
 *   unclean at the next launch, the app died in front of her: a freeze the system killed, or a native crash.
 * - Every report says which OTA ran: the versionCode alone does not tell one OTA from the next.
 */
export const LONG_STALL_MS = 5_000;
/** How often the heartbeat is saved while the app is in front. */
export const HEARTBEAT_EVERY_MS = 10_000;
/** An older heartbeat says nothing about the last run. */
const HEARTBEAT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type Heartbeat = { at: number; clean: boolean };

export const stallMessage = (ms: number): string => `El hilo de JS estuvo bloqueado ${Math.round(ms / 1000)} s (la app se sintió congelada).`;

export function heartbeatOf(raw: string | null): Heartbeat | null {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== 'object') return null;
    const { at, clean } = value as Record<string, unknown>;
    return typeof at === 'number' && typeof clean === 'boolean' ? { at, clean } : null;
  } catch {
    return null;
  }
}

/** The error to report at launch when the last run died in front of her; null after a clean exit. */
export function uncleanExitMessage(last: Heartbeat | null, now: number): string | null {
  if (!last || last.clean || now - last.at > HEARTBEAT_MAX_AGE_MS || now < last.at) return null;
  return `La app se cerró estando al frente (traba o cierre del sistema). Último latido: hace ${Math.max(1, Math.round((now - last.at) / 60_000))} min.`;
}

/** «0.1.199 · ota 754d897d»: the OTA that ran, or the version alone for the code inside the APK. */
export const reportVersion = (version: string, updateId: string | null | undefined): string => (updateId ? `${version} · ota ${updateId.slice(0, 8)}` : version);

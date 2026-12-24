/**
 * Keeps trying the FIRST connection to Mongo until the base answers.
 *
 * Why (power cut of 24/12/2026): the mini came back up before mongod could listen. mongod binds to
 * the LAN address, which was not up yet, so its first start failed and launchd started it again a
 * minute later. Meanwhile this app tried to connect once, got ECONNREFUSED and stayed alive without
 * a base: up, but every request timing out, until someone restarted it by hand.
 *
 * Edge cases, decided on purpose:
 * - Only the first connection needs this. Once connected, the driver reconnects by itself when
 *   mongod restarts, and queries wait (`bufferTimeoutMS`) instead of killing the process.
 * - A URI that cannot be parsed never improves by waiting, so it fails at once, loudly.
 * - Refused credentials keep retrying, slowly: the user can be fixed in Bóveda without a restart.
 * - The delays grow up to 30 s, so a long outage floods neither mongod nor the log. The log has the
 *   first failure, every 10th one and the recovery, not every attempt.
 * - Only after STILL_DOWN_MS without a base does it warn (once), and it warns again when the base
 *   comes back. A normal boot, where mongod lags a minute behind, warns nobody.
 * - The wait timer is unref'd, so a SIGTERM from launchd in the middle of an outage still stops
 *   the process at once.
 * - Messages pass through `redactMongoUri`: a Mongo URI carries the password.
 */
export const RETRY_DELAYS_MS: readonly number[] = [1_000, 2_000, 5_000, 10_000, 30_000];
export const STILL_DOWN_MS = 3 * 60_000;
/** Besides the first failure, one log line every this many attempts (about every 5 min at 30 s). */
const LOG_EVERY_ATTEMPTS = 10;

export type RetryHooks = {
  log?: (line: string) => void;
  /** Once, when the base has been missing for `stillDownMs`. */
  onStillDown?: (error: unknown, downForMs: number) => void;
  /** Once, when the base answers after `onStillDown` fired. */
  onRecovered?: (downForMs: number) => void;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  delaysMs?: readonly number[];
  stillDownMs?: number;
};

export const redactMongoUri = (text: string): string => text.replace(/mongodb(\+srv)?:\/\/\S+/gi, '<uri>');

const messageOf = (error: unknown): string => redactMongoUri(error instanceof Error ? error.message : String(error));

/** A bad URI is a configuration error: retrying it only hides it. */
export const isUnrecoverable = (error: unknown): boolean => error instanceof Error && error.name === 'MongoParseError';

const unrefSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms).unref();
  });

export async function connectWithRetry(connectOnce: () => Promise<unknown>, hooks: RetryHooks = {}): Promise<void> {
  const log = hooks.log ?? ((line: string) => console.log(line));
  const sleep = hooks.sleep ?? unrefSleep;
  const now = hooks.now ?? Date.now;
  const delays = hooks.delaysMs ?? RETRY_DELAYS_MS;
  const stillDownMs = hooks.stillDownMs ?? STILL_DOWN_MS;
  const startedAt = now();
  let warned = false;

  for (let attempt = 1; ; attempt += 1) {
    try {
      await connectOnce();
      const downForMs = now() - startedAt;
      if (attempt > 1) log(`[db] connected on attempt ${attempt}, after ${Math.round(downForMs / 1000)} s without a base`);
      if (warned) hooks.onRecovered?.(downForMs);
      return;
    } catch (error) {
      if (isUnrecoverable(error)) throw error;
      const downForMs = now() - startedAt;
      if (attempt === 1 || attempt % LOG_EVERY_ATTEMPTS === 0) {
        log(`[db] no base yet (attempt ${attempt}, ${Math.round(downForMs / 1000)} s): ${messageOf(error)}; trying again`);
      }
      if (!warned && downForMs >= stillDownMs) {
        warned = true;
        hooks.onStillDown?.(new Error(messageOf(error)), downForMs);
      }
      await sleep(delays[Math.min(attempt - 1, delays.length - 1)] ?? 30_000);
    }
  }
}

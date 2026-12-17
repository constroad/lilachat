/**
 * Who needs the foreground service, and when it may stop. PURE: the phone's calls come in `deps`.
 *
 * Why (17/12, E2E of the forms without signal): opened with something kept to send, the app started the service for the
 * uploads and the setting «Conexión permanente» off stopped it 10 ms later. Android had not delivered the start yet, so it
 * closed the app (`ForegroundServiceDidNotStartInTimeException`). So it stops only when nobody needs it, and never right
 * after a start.
 */
export type ServiceOwner = 'connection' | 'uploads';
export type ServiceKeeper = { hold: (owner: ServiceOwner) => void; release: (owner: ServiceOwner) => void };

/** Android gives a service 5 to 10 s to come up; a start of a busy opening takes less than 1. */
export const SETTLE_MS = 10_000;

export function createServiceKeeper(deps: { start: () => void; stop: () => void; after: (ms: number, run: () => void) => void; now: () => number }): ServiceKeeper {
  const owners = new Set<ServiceOwner>();
  let startedAt: number | null = null;
  const stopIfFree = (): void => {
    if (owners.size) return;
    // Never started by this opening: it may be one Android brought back on its own, and that one is safe to stop.
    const left = startedAt === null ? 0 : startedAt + SETTLE_MS - deps.now();
    if (left > 0) return deps.after(left, stopIfFree);
    startedAt = null;
    deps.stop();
  };
  return {
    hold: (owner) => {
      owners.add(owner);
      startedAt = deps.now();
      deps.start();
    },
    release: (owner) => {
      owners.delete(owner);
      stopIfFree();
    },
  };
}

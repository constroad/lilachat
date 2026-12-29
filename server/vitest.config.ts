import { defineConfig } from 'vitest/config';

/** Test files at once when nobody says otherwise: the Mac has 16 GB and is shared (29/12). */
const DEFAULT_WORKER_CAP = 3;

/** `CONSTROAD_GATES_WORKER_CAP` caps the workers; a missing or broken value means the default. */
export function workerCap(raw: string | undefined = process.env.CONSTROAD_GATES_WORKER_CAP): number {
  const cap = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(cap) && cap > 0 ? cap : DEFAULT_WORKER_CAP;
}

/**
 * Root config of the server tests; the two groups of files live in
 * `vitest.workspace.ts`. The pool is one for the whole run, so its size is here.
 *
 * **Files run side by side, each in its own process** (29/12). From 24/08 they
 * ran one at a time, because «Operation interrupted because client was closed»
 * turned a green CI red. That error was never one file closing another's
 * client: `forks` gives every file its own process and its own mongoose. It was
 * a file's own background work (the push and Lila's answer that `msg.send`
 * fires without waiting) still running when that file disconnected; those calls
 * now carry `.catch`, so it is a logged line, not a failure.
 *
 * What files really shared was the in-memory mongod: each file started its own
 * (about 150 starts per run) and they fought over its port. Now `globalSetup`
 * starts one and `startTestMongo` hands every file databases with its own
 * suffix (`src/testMongo.ts`). Socket and HTTP tests listen on port 0.
 */
export default defineConfig({
  test: {
    pool: 'forks',
    poolOptions: {
      // vitest 2 refuses a maximum under its minimum, and the default minimum is the CPU count.
      // VITEST_MAX_FORKS (the gates set it for related tests) still wins over this.
      forks: { maxForks: workerCap(), minForks: 1 },
    },
  },
});

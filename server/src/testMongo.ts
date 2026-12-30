import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The one in-memory mongod of the run, started by `test/setup/mongoGlobalSetup.ts`. */
    testMongoUri?: string;
  }
}

/** How many times to try before giving up. */
const ATTEMPTS = 4;
/** `mongod` starts in one second, and on this Mac with three suites at once it passed the 10 s by default (17/12). */
const LAUNCH_TIMEOUT_MS = 60_000;
/** MongoDB refuses database names of 64 bytes or more; the suffix takes 13. */
const MAX_DB_PREFIX_LENGTH = 40;
/** The database of a test that asks for none, like `getUri()` of `MongoMemoryServer`. */
const DEFAULT_DB_PREFIX = 'test';

/** A stretch this long with nothing in flight means a file's background work is done. */
const SETTLE_QUIET_MS = 150;
/** Never wait longer than this before disconnecting: a loop that queries forever still ends. */
const SETTLE_MAX_MS = 3_000;
const SETTLE_POLL_MS = 25;
// Taken before any test fakes the clock: a file that ends with fake timers still disconnects.
const realNow = Date.now.bind(Date);
const realSetTimeout = globalThis.setTimeout.bind(globalThis);

/**
 * Mongoose's own index builds on connect: one per index of every model the app
 * registers, which under load lasts past the last test. Cutting them was always
 * harmless, so a file never waits for them.
 */
const IGNORED_COMMANDS = new Set(['createIndexes']);

type CommandEvent = 'commandStarted' | 'commandSucceeded' | 'commandFailed';
type CommandEmitter = { on(event: CommandEvent, listener: (event: { commandName: string }) => void): unknown };
type SettleTiming = { quietMs: number; maxMs: number };
export type CommandTracker = { whenIdle(): Promise<void> };

/** What a test file uses of its MongoDB: the address of its own databases, and their cleanup. */
export type TestMongo = {
  getUri(dbName?: string): string;
  stop(): Promise<boolean>;
};

/**
 * The in-memory MongoDB, tried again when its port is taken.
 * `MongoMemoryServer` picks a free random port and only then binds it; in
 * between, another process can take it (other sessions on this Mac run their
 * tests too). The gate then failed «Port … already in use» on a random file,
 * which read as a flaky test (21/10). Only for the tests: `index.ts` never imports it.
 */
export async function launchTestMongo(create: () => Promise<MongoMemoryServer> = () => MongoMemoryServer.create({ instance: { launchTimeout: LAUNCH_TIMEOUT_MS } })): Promise<MongoMemoryServer> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      return await create();
    } catch (error) {
      lastError = error;
      if (!String(error instanceof Error ? error.message : error).includes('already in use')) throw error;
    }
  }
  throw lastError;
}

async function dropDatabases(baseUri: string, names: readonly string[]): Promise<void> {
  const client = new mongoose.mongo.MongoClient(baseUri);
  try {
    await client.connect();
    await Promise.all(names.map((name) => client.db(name).dropDatabase()));
  } finally {
    await client.close();
  }
}

/**
 * A test file's share of the run's one mongod (29/12). Every name the file asks
 * for gets the file's own random suffix, so two files running at once never
 * see each other's documents. `stop()` drops only those databases, with a
 * client of its own: it never closes the mongod nor anyone else's connection.
 */
export function sharedTestMongo(baseUri: string, drop: (baseUri: string, names: readonly string[]) => Promise<void> = dropDatabases): TestMongo {
  const suffix = randomBytes(6).toString('hex');
  const handedOut = new Set<string>();
  const root = baseUri.replace(/\/+$/, '');
  return {
    getUri(dbName = DEFAULT_DB_PREFIX) {
      const name = `${dbName.slice(0, MAX_DB_PREFIX_LENGTH)}_${suffix}`;
      handedOut.add(name);
      return `${root}/${name}`;
    },
    async stop() {
      if (handedOut.size > 0) await drop(`${root}/`, [...handedOut]);
      handedOut.clear();
      return true;
    },
  };
}

/**
 * The MongoDB of one test file. Inside the server suite it is a share of the
 * mongod that `globalSetup` started once; anywhere else (a config without that
 * setup) the file starts its own, as every file did before 29/12.
 */
export async function startTestMongo(): Promise<TestMongo> {
  // Imported here: `globalSetup` imports this module outside a test worker, where `vitest` cannot load. The E2E
  // harness (`scripts/e2e-dali.ts`) runs outside vitest too: there it starts its own.
  const sharedUri = await import('vitest').then(({ inject }) => inject('testMongoUri')).catch(() => undefined);
  if (sharedUri) return sharedTestMongo(sharedUri);
  const own = await launchTestMongo();
  return { getUri: (dbName) => own.getUri(dbName), stop: () => own.stop() };
}

/** Counts the commands a client has in flight, and waits for a quiet moment with none. */
export function trackCommands(client: CommandEmitter, timing: SettleTiming = { quietMs: SETTLE_QUIET_MS, maxMs: SETTLE_MAX_MS }): CommandTracker {
  let inFlight = 0;
  let lastActivity = realNow();
  const touch = (delta: number) => ({ commandName }: { commandName: string }) => {
    if (IGNORED_COMMANDS.has(commandName)) return;
    inFlight = Math.max(0, inFlight + delta);
    lastActivity = realNow();
  };
  client.on('commandStarted', touch(1));
  client.on('commandSucceeded', touch(-1));
  client.on('commandFailed', touch(-1));
  const busy = () => inFlight > 0 || realNow() - lastActivity < timing.quietMs;
  return {
    async whenIdle() {
      for (let waited = 0; waited < timing.maxMs && busy(); waited += SETTLE_POLL_MS) {
        await new Promise((resolve) => realSetTimeout(resolve, SETTLE_POLL_MS));
      }
    },
  };
}

/**
 * `mongoose.disconnect()` waits for the file's own background work (29/12).
 * The app fires the push, Lila's answer and the «últ. vez» without waiting, on
 * purpose; a test that disconnects right after its last request cut those
 * queries: «Operation interrupted because client was closed». Every test file
 * gets this from `test/setup/settleMongoose.ts`, so no `afterAll` needs a sleep.
 */
export function settleBeforeDisconnect(target: typeof mongoose = mongoose): void {
  const connect = target.connect.bind(target);
  const disconnect = target.disconnect.bind(target);
  let tracker: CommandTracker | undefined;
  target.connect = (async (uri: string, options?: mongoose.ConnectOptions) => {
    const connected = await connect(uri, { monitorCommands: true, ...options });
    tracker = trackCommands(target.connection.getClient());
    return connected;
  }) as typeof target.connect;
  target.disconnect = (async () => {
    await tracker?.whenIdle();
    tracker = undefined;
    return disconnect();
  }) as typeof target.disconnect;
}

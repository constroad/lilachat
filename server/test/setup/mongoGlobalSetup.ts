import type { GlobalSetupContext } from 'vitest/node';
import { launchTestMongo } from '../../src/testMongo.js';

/**
 * One in-memory mongod for the whole run (29/12). Each file used to start its
 * own: about 150 mongod starts and stops per run, on one file at a time. Now
 * every file gets its own databases on this one (`startTestMongo`), so files
 * run side by side without seeing each other's documents.
 */
export default async function setup({ provide }: GlobalSetupContext): Promise<() => Promise<void>> {
  const mongo = await launchTestMongo();
  provide('testMongoUri', mongo.getUri());
  return async () => {
    await mongo.stop();
  };
}

import { EventEmitter } from 'node:events';
import mongoose from 'mongoose';
import { describe, expect, inject, it, vi } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { launchTestMongo, sharedTestMongo, startTestMongo, trackCommands } from './testMongo.js';

const server = {} as MongoMemoryServer;
const BASE_URI = 'mongodb://127.0.0.1:27999/';

describe('launchTestMongo', () => {
  it('tries again when another process took the port', async () => {
    const create = vi.fn<() => Promise<MongoMemoryServer>>().mockRejectedValueOnce(new Error('Port "60747" already in use')).mockResolvedValueOnce(server);
    await expect(launchTestMongo(create)).resolves.toBe(server);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('any other error stops at once', async () => {
    const create = vi.fn<() => Promise<MongoMemoryServer>>().mockRejectedValue(new Error('binary not found'));
    await expect(launchTestMongo(create)).rejects.toThrow('binary not found');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('gives up after four tries', async () => {
    const create = vi.fn<() => Promise<MongoMemoryServer>>().mockRejectedValue(new Error('Port "1" already in use'));
    await expect(launchTestMongo(create)).rejects.toThrow('already in use');
    expect(create).toHaveBeenCalledTimes(4);
  });
});

describe('sharedTestMongo', () => {
  it('two files asking for the same name get different databases', () => {
    const first = sharedTestMongo(BASE_URI, vi.fn());
    const second = sharedTestMongo(BASE_URI, vi.fn());
    expect(first.getUri('lilachat_test')).not.toBe(second.getUri('lilachat_test'));
    expect(first.getUri()).not.toBe(second.getUri());
  });

  it('one file gets the same database each time it asks for a name', () => {
    const mongo = sharedTestMongo(BASE_URI, vi.fn());
    expect(mongo.getUri('lilachat_test')).toBe(mongo.getUri('lilachat_test'));
    expect(mongo.getUri('lilachat_test')).toMatch(/^mongodb:\/\/127\.0\.0\.1:27999\/lilachat_test_[0-9a-f]{12}$/);
  });

  it('a long name is cut so MongoDB accepts it', () => {
    const name = sharedTestMongo(BASE_URI, vi.fn()).getUri('x'.repeat(80)).split('/').pop() ?? '';
    expect(name.length).toBeLessThan(64);
  });

  it('stop drops only the databases this file was given', async () => {
    const drop = vi.fn<(baseUri: string, names: readonly string[]) => Promise<void>>().mockResolvedValue();
    const mongo = sharedTestMongo(BASE_URI, drop);
    const first = mongo.getUri('a').split('/').pop();
    const second = mongo.getUri().split('/').pop();
    await expect(mongo.stop()).resolves.toBe(true);
    expect(drop).toHaveBeenCalledWith(BASE_URI, [first, second]);
  });

  it('stop of a file that never asked for a database touches nothing', async () => {
    const drop = vi.fn<(baseUri: string, names: readonly string[]) => Promise<void>>();
    await sharedTestMongo(BASE_URI, drop).stop();
    expect(drop).not.toHaveBeenCalled();
  });

  it('a failed drop reaches the test instead of passing in silence', async () => {
    const mongo = sharedTestMongo(BASE_URI, vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED')));
    mongo.getUri();
    await expect(mongo.stop()).rejects.toThrow('ECONNREFUSED');
  });
});

describe('startTestMongo on the run\'s one mongod', () => {
  it('the suite provides it', () => {
    expect(inject('testMongoUri')).toMatch(/^mongodb:\/\//);
  });

  it('a file that stops never closes the client of a file still running (29/12)', async () => {
    const [finished, running] = await Promise.all([startTestMongo(), startTestMongo()]);
    const finishedConnection = await mongoose.createConnection(finished.getUri('lilachat_test')).asPromise();
    const runningConnection = await mongoose.createConnection(running.getUri('lilachat_test')).asPromise();
    try {
      await runningConnection.collection('notes').insertOne({ text: 'still here' });
      await finishedConnection.collection('notes').insertOne({ text: 'gone soon' });
      const finishedName = finishedConnection.name;
      await finishedConnection.close();
      await finished.stop();
      await expect(runningConnection.collection('notes').countDocuments()).resolves.toBe(1);
      const { databases } = await runningConnection.getClient().db().admin().listDatabases();
      expect(databases.map(({ name }) => name)).not.toContain(finishedName);
    } finally {
      await runningConnection.close();
      await running.stop();
    }
  });
});

describe('trackCommands', () => {
  const timing = { quietMs: 20, maxMs: 400 };
  const FIND = { commandName: 'find' };
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it('waits until the command in flight ends', async () => {
    const client = new EventEmitter();
    const tracker = trackCommands(client, timing);
    client.emit('commandStarted', FIND);
    let idle = false;
    const waiting = tracker.whenIdle().then(() => { idle = true; });
    await pause(80);
    expect(idle).toBe(false);
    client.emit('commandSucceeded', FIND);
    await waiting;
    expect(idle).toBe(true);
  });

  it('a failed command also ends', async () => {
    const client = new EventEmitter();
    const tracker = trackCommands(client, timing);
    client.emit('commandStarted', FIND);
    client.emit('commandFailed', FIND);
    const started = Date.now();
    await tracker.whenIdle();
    expect(Date.now() - started).toBeLessThan(200);
  });

  it('gives up at the maximum when a command never ends', async () => {
    const client = new EventEmitter();
    const tracker = trackCommands(client, timing);
    client.emit('commandStarted', FIND);
    const started = Date.now();
    await tracker.whenIdle();
    expect(Date.now() - started).toBeGreaterThanOrEqual(timing.maxMs - 50);
  });

  it('never waits for mongoose\'s own index builds', async () => {
    const client = new EventEmitter();
    const tracker = trackCommands(client, timing);
    client.emit('commandStarted', { commandName: 'createIndexes' });
    const started = Date.now();
    await tracker.whenIdle();
    expect(Date.now() - started).toBeLessThan(200);
  });
});

describe('mongoose.disconnect in a test file', () => {
  it('lets a query fired without waiting finish instead of cutting it (29/12)', async () => {
    const mongo = await startTestMongo();
    try {
      await mongoose.connect(mongo.getUri('settle'));
      const notes = mongoose.connection.collection('notes');
      const fired = notes.insertOne({ text: 'fired and forgotten' });
      await mongoose.disconnect();
      await expect(fired).resolves.toMatchObject({ acknowledged: true });
      await mongoose.connect(mongo.getUri('settle'));
      await expect(mongoose.connection.collection('notes').countDocuments()).resolves.toBe(1);
    } finally {
      await mongoose.disconnect();
      await mongo.stop();
    }
  });
});

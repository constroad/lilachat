import { describe, expect, it, vi } from 'vitest';
import { connectWithRetry, RETRY_DELAYS_MS, redactMongoUri } from '../src/dbRetry.js';

/** A fake clock: each sleep moves time forward, so a 3-minute outage runs in microseconds. */
function harness(failures: unknown[]) {
  let clock = 0;
  const sleeps: number[] = [];
  const lines: string[] = [];
  const connectOnce = vi.fn(async () => {
    const next = failures.shift();
    if (next) throw next;
  });
  const hooks = {
    log: (line: string) => lines.push(line),
    now: () => clock,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      clock += ms;
    },
    onStillDown: vi.fn(),
    onRecovered: vi.fn(),
  };
  return { connectOnce, hooks, sleeps, lines };
}

const refused = () => Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:27017'), { name: 'MongooseServerSelectionError' });

describe('connectWithRetry', () => {
  it('connects on the first try without waiting or logging', async () => {
    // Arrange
    const h = harness([]);
    // Act
    await connectWithRetry(h.connectOnce, h.hooks);
    // Assert
    expect(h.connectOnce).toHaveBeenCalledTimes(1);
    expect(h.sleeps).toEqual([]);
    expect(h.lines).toEqual([]);
  });

  it('waits for mongod after a boot and grows the delay up to the cap', async () => {
    // Arrange: mongod refuses 7 times (the boot after the power cut)
    const h = harness(Array.from({ length: 7 }, refused));
    // Act
    await connectWithRetry(h.connectOnce, h.hooks);
    // Assert
    expect(h.connectOnce).toHaveBeenCalledTimes(8);
    expect(h.sleeps).toEqual([1_000, 2_000, 5_000, 10_000, 30_000, 30_000, 30_000]);
    expect(h.lines.at(-1)).toMatch(/connected on attempt 8/);
  });

  it('a normal boot (base back within a minute) warns nobody', async () => {
    // Arrange
    const h = harness([refused(), refused(), refused()]);
    // Act
    await connectWithRetry(h.connectOnce, h.hooks);
    // Assert
    expect(h.hooks.onStillDown).not.toHaveBeenCalled();
    expect(h.hooks.onRecovered).not.toHaveBeenCalled();
  });

  it('warns once after 3 minutes without a base, and again when it comes back', async () => {
    // Arrange: 20 refusals = well over 3 minutes on the fake clock
    const h = harness(Array.from({ length: 20 }, refused));
    // Act
    await connectWithRetry(h.connectOnce, h.hooks);
    // Assert
    expect(h.hooks.onStillDown).toHaveBeenCalledTimes(1);
    expect(h.hooks.onStillDown.mock.calls[0]?.[1]).toBeGreaterThanOrEqual(3 * 60_000);
    expect(h.hooks.onRecovered).toHaveBeenCalledTimes(1);
  });

  it('logs the first failure and every 10th, not every attempt', async () => {
    // Arrange
    const h = harness(Array.from({ length: 20 }, refused));
    // Act
    await connectWithRetry(h.connectOnce, h.hooks);
    // Assert
    const failures = h.lines.filter((line) => line.includes('no base yet'));
    expect(failures.map((line) => line.match(/attempt (\d+)/)?.[1])).toEqual(['1', '10', '20']);
  });

  it('a URI that cannot be parsed fails at once instead of looping', async () => {
    // Arrange
    const bad = Object.assign(new Error('Invalid scheme'), { name: 'MongoParseError' });
    const h = harness([bad]);
    // Act + Assert
    await expect(connectWithRetry(h.connectOnce, h.hooks)).rejects.toThrow('Invalid scheme');
    expect(h.sleeps).toEqual([]);
  });

  it('refused credentials keep retrying (they can be fixed in Bóveda without a restart)', async () => {
    // Arrange
    const auth = Object.assign(new Error('Authentication failed.'), { name: 'MongoServerError' });
    const h = harness([auth, auth]);
    // Act
    await connectWithRetry(h.connectOnce, h.hooks);
    // Assert
    expect(h.connectOnce).toHaveBeenCalledTimes(3);
  });

  it('never writes a Mongo URI (it carries the password) to the log or the warning', async () => {
    // Arrange
    const leaky = new Error('failed for mongodb://app:secret@127.0.0.1:27017/db');
    const h = harness(Array.from({ length: 20 }, () => leaky));
    // Act
    await connectWithRetry(h.connectOnce, h.hooks);
    // Assert
    expect(h.lines.join('\n')).not.toContain('secret');
    expect((h.hooks.onStillDown.mock.calls[0]?.[0] as Error | undefined)?.message).not.toContain('secret');
  });

  it('the real wait does not keep the process alive (a SIGTERM during an outage stops it)', async () => {
    // Arrange
    const unref = vi.fn();
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void) => {
      fn();
      return { unref } as unknown as NodeJS.Timeout;
    }) as typeof setTimeout);
    const failures = [refused()];
    // Act
    await connectWithRetry(async () => {
      const next = failures.shift();
      if (next) throw next;
    }, { log: () => undefined });
    spy.mockRestore();
    // Assert
    expect(unref).toHaveBeenCalledTimes(1);
  });

  it('the delays stay bounded at 30 s', () => {
    expect(Math.max(...RETRY_DELAYS_MS)).toBe(30_000);
  });

  it('redacts mongodb and mongodb+srv URIs', () => {
    expect(redactMongoUri('x mongodb+srv://u:p@h/db y')).toBe('x <uri> y');
  });
});

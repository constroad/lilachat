import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DRIVE_CACHES, forgetDriveCaches } from './driveCaches';

/** José 30/12: what the Drive keeps in this browser belongs to whoever is signed in; logout takes it too. */
afterEach(() => vi.unstubAllGlobals());

describe('the Drive caches of the service worker', () => {
  it('are the ones the worker writes', () => {
    const worker = readFileSync(join(__dirname, '..', '..', 'public', 'sw.js'), 'utf8');
    for (const name of DRIVE_CACHES) expect(worker).toContain(`'${name}'`);
  });

  it('logout deletes both', async () => {
    const deleted: string[] = [];
    vi.stubGlobal('caches', { delete: async (name: string) => (deleted.push(name), true) });
    await forgetDriveCaches();
    expect(deleted.sort()).toEqual(['obrix-drive-pictures', 'obrix-drive-previews']);
  });

  it('a browser without Cache Storage signs out the same', async () => {
    vi.stubGlobal('caches', undefined);
    await expect(forgetDriveCaches()).resolves.toBeUndefined();
  });
});

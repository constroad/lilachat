import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async (key: string) => disk.get(key) ?? null, setItem: async (key: string, value: string) => void disk.set(key, value), removeItem: async (key: string) => void disk.delete(key) },
}));

import { forgetKeptConditions, keptConditionsStore } from './keptConditions';

/** lilachat 22/12: the last street and weather the server gave stay on the phone for a site without signal, until the session closes. */
describe('the kept conditions of this phone', () => {
  beforeEach(() => disk.clear());

  it('keeps one reading and gives it back', async () => {
    const kept = { lat: -12.05, lng: -77.04, at: 1, conditions: { street: 'Jr. Conchucos', weather: 'Nublado · 18 °C' } };
    await keptConditionsStore.write(kept);
    expect(await keptConditionsStore.read()).toEqual(kept);
  });

  it('closing the session forgets it, and a broken copy reads as none', async () => {
    await keptConditionsStore.write({ lat: 0, lng: 0, at: 1, conditions: { street: 'X', weather: null } });
    await forgetKeptConditions();
    expect(await keptConditionsStore.read()).toBeNull();
    disk.set('lilachat:field-reading', '{oops');
    expect(await keptConditionsStore.read()).toBeNull();
  });
});

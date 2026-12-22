import { afterEach, describe, expect, it } from 'vitest';
import { forgetKeptConditions, keptConditionsStore } from './keptConditions';

/** lilachat 22/12: the last street and weather the server gave stay in this browser for a site without signal, until the session closes. */
describe('the kept conditions of this browser', () => {
  afterEach(() => localStorage.clear());

  it('keeps one reading and gives it back', async () => {
    const kept = { lat: -12.05, lng: -77.04, at: 1, conditions: { street: 'Jr. Conchucos', weather: 'Nublado · 18 °C' } };
    await keptConditionsStore.write(kept);
    expect(await keptConditionsStore.read()).toEqual(kept);
  });

  it('closing the session forgets it, and a broken copy reads as none', async () => {
    await keptConditionsStore.write({ lat: 0, lng: 0, at: 1, conditions: { street: 'X', weather: null } });
    forgetKeptConditions();
    expect(await keptConditionsStore.read()).toBeNull();
    localStorage.setItem('lilachat.field-reading', '{oops');
    expect(await keptConditionsStore.read()).toBeNull();
  });
});

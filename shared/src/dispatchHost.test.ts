import { describe, expect, it, vi } from 'vitest';
import type { DispatchDesk } from './dispatchDesk.js';
import { closeDispatches, openDispatches, opensDispatches, watchOpenDispatches } from './dispatchHost.js';

describe('the one «Despachos» on screen', () => {
  const place = { jwt: 'j', spaceId: 's' };
  it('only its own row opens it, read at once and with what was left to send; closing tells who draws it', async () => {
    const load = vi.fn(async () => undefined);
    const resume = vi.fn(async () => undefined);
    const kept = async () => [];
    const deskFor = vi.fn(() => ({ load, resume }) as unknown as DispatchDesk);
    const told = vi.fn();
    const stop = watchOpenDispatches(told);
    expect(opensDispatches({ kind: 'shortcut', key: 'cubicar' }, place, deskFor, kept)).toBe(false);
    expect(opensDispatches({ kind: 'shortcut', key: 'cola_de_despachos' }, null, deskFor, kept)).toBe(false);
    expect(deskFor).not.toHaveBeenCalled();
    expect(opensDispatches({ kind: 'shortcut', key: 'cola_de_despachos' }, place, deskFor, kept)).toBe(true);
    expect([load.mock.calls.length, openDispatches()?.place]).toEqual([1, place]);
    await vi.waitFor(() => expect(resume).toHaveBeenCalledWith([]));
    closeDispatches();
    stop();
    expect([openDispatches(), told.mock.calls.length]).toEqual([null, 2]);
  });
});

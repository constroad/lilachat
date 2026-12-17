import { describe, expect, it, vi } from 'vitest';
import type { DispatchDesk } from './dispatchDesk.js';
import { closeDispatches, openDispatches, opensDispatches, resumeDispatches, watchOpenDispatches } from './dispatchHost.js';
import { limaDay } from './plantExtras.js';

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

  it('a signal that returns in the middle of a pass gets another one when it ends', async () => {
    let free = () => undefined as void;
    const load = vi.fn(() => new Promise<void>((resolve) => (free = () => resolve())));
    const desk = { load, retryUploads: async () => undefined, resume: async () => undefined, state: { day: limaDay(Date.now()) } } as unknown as DispatchDesk;
    const pass = resumeDispatches([place], () => desk, async () => []);
    await resumeDispatches([place], () => desk, async () => []);
    expect(load).toHaveBeenCalledTimes(1);
    free();
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    free();
    await pass;
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('with the screen closed, the passes of the same day share one desk: what landed is not read again as new (E2E 17/12)', async () => {
    const desk = { load: async () => undefined, retryUploads: async () => undefined, resume: async () => undefined, state: { day: limaDay(Date.now()) } } as unknown as DispatchDesk;
    const deskFor = vi.fn(() => desk);
    const other = { jwt: 'j', spaceId: 'reuse' };
    await resumeDispatches([other], deskFor, async () => []);
    await resumeDispatches([other], deskFor, async () => []);
    expect(deskFor).toHaveBeenCalledTimes(1);
  });
});

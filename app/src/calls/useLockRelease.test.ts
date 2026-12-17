import { describe, expect, it, vi } from 'vitest';

vi.mock('../../modules/llamada-entrante/src', () => ({ llamadaNativa: { soltarBloqueo: vi.fn() } }));
const { releasesLock } = await import('./useLockRelease');

/** 17/12: a call opened the closed app over the lock and the first render sent it back; the screen went dark in a second. */
describe('going back behind the lock', () => {
  it('not at the first render, when nothing was going on yet', () => expect(releasesLock({ was: false, is: false, other: false })).toBe(false));
  it('when the call that was going on is over', () => expect(releasesLock({ was: true, is: false, other: false })).toBe(true));
  it('not while it rings or goes on, nor with another call on', () => {
    expect(releasesLock({ was: true, is: true, other: false })).toBe(false);
    expect(releasesLock({ was: true, is: false, other: true })).toBe(false);
  });
});

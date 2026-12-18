import { afterEach, describe, expect, it, vi } from 'vitest';
import { activarVersionNueva, ESPERA_DEL_MANDO_MS } from './serviceWorker';

/** «Recargar» must reach the waiting worker and never leave the band stuck (José 18/12). */
function fakeWorker(registration: { waiting: { postMessage: ReturnType<typeof vi.fn> } | null }) {
  const listeners: Record<string, () => void> = {};
  vi.stubGlobal('navigator', { serviceWorker: { addEventListener: (type: string, fn: () => void) => (listeners[type] = fn), getRegistration: async () => registration } });
  const reload = vi.fn();
  vi.stubGlobal('location', { reload });
  return { listeners, reload };
}

describe('activarVersionNueva', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('tells the waiting worker to activate, and reloads once when it takes over', async () => {
    const waiting = { postMessage: vi.fn() };
    const { listeners, reload } = fakeWorker({ waiting });
    activarVersionNueva();
    await Promise.resolve();
    await Promise.resolve();
    expect(waiting.postMessage).toHaveBeenCalledWith({ tipo: 'activar' });
    listeners.controllerchange?.();
    listeners.controllerchange?.();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('a worker that never takes over does not leave the band stuck: it reloads after the wait', async () => {
    vi.useFakeTimers();
    const { reload } = fakeWorker({ waiting: { postMessage: vi.fn() } });
    activarVersionNueva();
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(ESPERA_DEL_MANDO_MS);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('with no waiting worker it just reloads', async () => {
    const { reload } = fakeWorker({ waiting: null });
    activarVersionNueva();
    await Promise.resolve();
    await Promise.resolve();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

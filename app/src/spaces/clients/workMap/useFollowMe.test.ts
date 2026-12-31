// @vitest-environment jsdom
import { act, cleanup, renderHook } from '../../../../../node_modules/@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The app carries React 19 and no DOM renderer: its hooks run on the web's React, which is the one the renderer uses.
vi.mock('react', async () => {
  const { createRequire } = await import('node:module');
  return createRequire(import.meta.url)('../../../../../node_modules/react/index.js');
});
vi.mock('react-native', () => ({ AppState: { currentState: 'active', addEventListener: (_event: string, listener: (next: string) => void) => { gps.appState = listener; return { remove: () => undefined }; } } }));
const gps = vi.hoisted(() => ({
  watches: 0,
  requests: 0,
  reads: 0,
  /** Android opens its permission screen even when the permission is granted: the app goes to the background and back. */
  requestPausesApp: false,
  watchFails: false,
  appState: null as null | ((next: string) => void),
  coarse: null as null | { coords: { latitude: number; longitude: number; accuracy: number } },
  reported: [] as Array<{ message: string; origin?: string }>,
}));
vi.mock('expo-location', () => ({
  Accuracy: { Balanced: 3, BestForNavigation: 6 },
  requestForegroundPermissionsAsync: async () => {
    gps.requests += 1;
    if (gps.requestPausesApp) {
      gps.appState?.('background');
      await Promise.resolve();
      gps.appState?.('active');
    }
    return { status: 'granted' };
  },
  getForegroundPermissionsAsync: async () => {
    gps.reads += 1;
    return { status: 'granted' };
  },
  getLastKnownPositionAsync: async () => null,
  // Indoors: the watch starts and never reads anything.
  watchPositionAsync: async () => {
    gps.watches += 1;
    // The phone's location off: Google asks to turn it on, and «No thanks» ends the request.
    if (gps.watchFails) throw new Error('Location services are disabled');
    return { remove: () => undefined };
  },
  getCurrentPositionAsync: async () => {
    if (!gps.coarse) throw new Error('no network fix');
    return gps.coarse;
  },
}));
vi.mock('../../../diagnostico/diagnostico', () => ({ registrarError: async (error: Error, origin?: string) => void gps.reported.push({ message: error.message, origin }) }));
const { useFollowMe } = await import('./useFollowMe');

/** José 31/12, indoors: «Buscando tu ubicación…» for ever, «no hay ni un reintentar». */
describe('useFollowMe with no GPS fix', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    gps.watches = 0;
    gps.requests = 0;
    gps.reads = 0;
    gps.requestPausesApp = false;
    gps.coarse = null;
    gps.watchFails = false;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const flush = async () => {
    for (let round = 0; round < 5; round += 1) await act(async () => { await Promise.resolve(); });
  };

  it('turns slow after 15 s, reports the wait once, and «Reintentar» starts the watch again', async () => {
    const { result } = renderHook(() => useFollowMe(true));
    await flush();
    expect(gps.watches).toBe(1);
    expect(result.current.slow).toBe(false);
    await act(async () => { vi.advanceTimersByTime(15_000); });
    await flush();
    expect(result.current).toMatchObject({ fix: null, slow: true });
    expect(gps.reported).toEqual([{ message: 'gps_timeout: sin lectura del GPS en 15 s · permiso granted · precisión BestForNavigation', origin: 'gps' }]);
    act(() => result.current.retry());
    await flush();
    expect(result.current.slow).toBe(false);
    expect(gps.watches).toBe(2);
    await act(async () => { vi.advanceTimersByTime(15_000); });
    await flush();
    expect(gps.reported).toHaveLength(1);
  });

  it('takes the network\'s coarse reading, marked as such, when the GPS does not answer', async () => {
    gps.coarse = { coords: { latitude: -12.06, longitude: -77.04, accuracy: 350 } };
    const { result } = renderHook(() => useFollowMe(true));
    await flush();
    await act(async () => { vi.advanceTimersByTime(15_000); });
    await flush();
    expect(result.current.fix).toEqual({ point: { lat: -12.06, lng: -77.04 }, accuracyM: 350, headingDeg: null, coarse: true });
    expect(result.current.slow).toBe(false);
  });

  it('with the location off it says so at once and does not ask again on its own when she comes back (José 31/12)', async () => {
    gps.watchFails = true;
    const { result } = renderHook(() => useFollowMe(true));
    await flush();
    expect(gps.watches).toBe(1);
    expect(result.current).toMatchObject({ slow: true, off: true });
    // Google's «turn on location» dialog takes the app to the background and back: that alone must not ask again.
    act(() => gps.appState?.('background'));
    act(() => gps.appState?.('active'));
    await flush();
    expect(gps.watches).toBe(1);
    act(() => result.current.retry());
    await flush();
    expect(gps.watches).toBe(2);
  });

  it('asks the permission once: the return from Android\'s permission screen does not ask again, so the watch lives (José 31/12, Samsung)', async () => {
    // Each ask went to the background and back, and each return asked again: the watch and the 15 s wait never lived.
    gps.requestPausesApp = true;
    const { result } = renderHook(() => useFollowMe(true));
    await flush();
    await flush();
    expect(gps.requests).toBe(1);
    expect(gps.watches).toBe(1);
    await act(async () => { vi.advanceTimersByTime(15_000); });
    await flush();
    expect(result.current).toMatchObject({ fix: null, slow: true });
  });

  it('coming back from the background reads the permission without asking; «Reintentar» and a new opening ask again', async () => {
    const { result, rerender } = renderHook(({ on }) => useFollowMe(on), { initialProps: { on: true } });
    await flush();
    expect(gps.requests).toBe(1);
    act(() => gps.appState?.('background'));
    act(() => gps.appState?.('active'));
    await flush();
    expect(gps.requests).toBe(1);
    expect(gps.watches).toBe(2);
    act(() => result.current.retry());
    await flush();
    expect(gps.requests).toBe(2);
    rerender({ on: false });
    rerender({ on: true });
    await flush();
    expect(gps.requests).toBe(3);
  });

});

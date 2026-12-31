import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GPS_WAIT_MS } from '@lilachat/shared';
import { useWatchedFix } from './fieldFollowWeb';

type Watch = { ok: PositionCallback; fail?: PositionErrorCallback | null; options?: PositionOptions };
const gps = { watches: [] as Watch[], coarse: [] as Watch[], cleared: [] as number[] };

const position = (lat: number, lng: number, accuracy: number) => ({ coords: { latitude: lat, longitude: lng, accuracy, heading: null, speed: null }, timestamp: Date.now() }) as unknown as GeolocationPosition;
const failure = (code: number) => ({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: '' }) as GeolocationPositionError;

beforeEach(() => {
  vi.useFakeTimers();
  gps.watches = [];
  gps.coarse = [];
  gps.cleared = [];
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      watchPosition: (ok: PositionCallback, fail?: PositionErrorCallback | null, options?: PositionOptions) => gps.watches.push({ ok, fail, options }),
      clearWatch: (id: number) => gps.cleared.push(id),
      getCurrentPosition: (ok: PositionCallback, fail?: PositionErrorCallback | null, options?: PositionOptions) => gps.coarse.push({ ok, fail, options }),
    },
  });
});
afterEach(() => vi.useRealTimers());

describe('the web «Recorrido» waiting for the GPS (José 31/12, same as the APK)', () => {
  it('after 15 s with no reading it says so and asks the network for a coarse fix, marked as coarse', () => {
    const { result } = renderHook(() => useWatchedFix(true));
    expect(gps.watches).toHaveLength(1);
    expect(gps.watches[0]!.options?.enableHighAccuracy).toBe(true);
    expect(result.current.slow).toBe(false);
    act(() => vi.advanceTimersByTime(GPS_WAIT_MS));
    expect(result.current.slow).toBe(true);
    expect(gps.coarse).toHaveLength(1);
    expect(gps.coarse[0]!.options?.enableHighAccuracy).toBe(false);
    act(() => gps.coarse[0]!.ok(position(-11.55, -77.19, 350)));
    expect(result.current.fix).toMatchObject({ point: { lat: -11.55, lng: -77.19 }, accuracyM: 350, coarse: true });
    // The GPS wins as soon as it arrives.
    act(() => gps.watches[0]!.ok(position(-11.5512, -77.1934, 6)));
    expect(result.current.fix).toMatchObject({ accuracyM: 6, coarse: false });
    expect(result.current.slow).toBe(false);
  });

  it('a reading before 15 s never shows the wait', () => {
    const { result } = renderHook(() => useWatchedFix(true));
    act(() => gps.watches[0]!.ok(position(-11.5512, -77.1934, 6)));
    act(() => vi.advanceTimersByTime(GPS_WAIT_MS * 2));
    expect(result.current.slow).toBe(false);
    expect(gps.coarse).toHaveLength(0);
  });

  it('with the location off it says so at once, and «Reintentar» starts the reading again', () => {
    const { result } = renderHook(() => useWatchedFix(true));
    act(() => gps.watches[0]!.fail?.(failure(2)));
    expect(result.current.off).toBe(true);
    act(() => result.current.retry());
    expect(result.current.off).toBe(false);
    expect(result.current.slow).toBe(false);
    expect(gps.cleared).toHaveLength(1);
    expect(gps.watches).toHaveLength(2);
  });

  it('a denied permission is not a wait', () => {
    const { result } = renderHook(() => useWatchedFix(true));
    act(() => gps.watches[0]!.fail?.(failure(1)));
    expect(result.current.denied).toBe(true);
    act(() => vi.advanceTimersByTime(GPS_WAIT_MS));
    expect(result.current.slow).toBe(false);
    expect(gps.coarse).toHaveLength(0);
  });

  it('turned off, nothing watches and the state is clean', () => {
    const { result, rerender } = renderHook(({ on }) => useWatchedFix(on), { initialProps: { on: true } });
    act(() => vi.advanceTimersByTime(GPS_WAIT_MS));
    rerender({ on: false });
    expect(result.current).toMatchObject({ fix: null, denied: false, slow: false, off: false });
    expect(gps.cleared).toHaveLength(1);
  });
});

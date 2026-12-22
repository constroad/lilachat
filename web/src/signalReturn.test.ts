// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { fetchUpload, onSignalReturn } from './signalReturn';

afterEach(() => void vi.unstubAllGlobals());

it('a file on its way ends when the network goes, and whoever waits hears it return', async () => {
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('cut')))));
  const sending = fetchUpload('/x', { method: 'POST' });
  window.dispatchEvent(new Event('offline'));
  await expect(sending).rejects.toThrow('cut');
  const heard = vi.fn();
  const stop = onSignalReturn(heard);
  window.dispatchEvent(new Event('online'));
  stop();
  window.dispatchEvent(new Event('online'));
  expect(heard).toHaveBeenCalledTimes(1);
});

it('hands over the whole answer', async () => {
  vi.stubGlobal('fetch', async () => new Response('{"mediaId":"m1"}', { status: 201 }));
  const answer = await fetchUpload('/x', { method: 'POST' });
  expect([answer.status, await answer.json()]).toEqual([201, { mediaId: 'm1' }]);
});

it('a small file that never gets an answer is cut in about half a minute, not ten (a stale connection, Test 22/12)', async () => {
  vi.useFakeTimers();
  try {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('cut')))));
    const small = new FormData();
    small.append('file', new Blob([new Uint8Array(40_000)]), 'ingreso.jpg');
    const sending = fetchUpload('/x', { method: 'POST', body: small });
    const caught = sending.catch((error: Error) => error.message);
    await vi.advanceTimersByTimeAsync(35_000);
    expect(await caught).toBe('cut');
  } finally {
    vi.useRealTimers();
  }
});

it('a bigger file gets the time a slow network needs before it is cut', async () => {
  vi.useFakeTimers();
  try {
    let cut = false;
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => ((cut = true), reject(new Error('cut'))))));
    const video = new FormData();
    video.append('file', new Blob([new Uint8Array(4_000_000)]), 'salida.mp4');
    void fetchUpload('/x', { method: 'POST', body: video }).catch(() => undefined);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(cut).toBe(false);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(cut).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

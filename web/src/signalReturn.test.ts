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

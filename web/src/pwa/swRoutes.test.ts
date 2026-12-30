import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

/**
 * E2E 12/11: a service detail waited 48 s in the browser BEFORE leaving (resource timing:
 * fetchStart − startTime), the server answered in 1.2 s. The worker does nothing with the API
 * or the socket, yet every request waited for it to wake up. Static routing sends them straight
 * to the network; a browser without it keeps the old path.
 */
const script = readFileSync(join(__dirname, '..', '..', 'public', 'sw.js'), 'utf8');
type Handler = (event: Record<string, unknown>) => void;

function workerOf(): Record<string, Handler> {
  const handlers: Record<string, Handler> = {};
  const self = { addEventListener: (type: string, handler: Handler) => { handlers[type] = handler; }, location: { origin: 'https://lilachat.constroad.com' }, registration: {}, clients: {} };
  const caches = { open: async () => ({ put: async () => undefined, addAll: async () => undefined }), keys: async () => [] };
  const fetchShell = vi.fn(async () => new Response('<html></html>'));
  // The worker resolves '/' against its own origin; in the test there is none.
  const RequestOf = class { constructor(readonly url: string) {} };
  new Function('self', 'caches', 'fetch', 'Request', script)(self, caches, fetchShell, RequestOf);
  return handlers;
}

describe('service worker static routes', () => {
  it('on install the API and the socket go to the network without the worker', async () => {
    const addRoutes = vi.fn(async () => undefined);
    const waits: Promise<unknown>[] = [];

    workerOf().install!({ addRoutes, waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    await Promise.all(waits);

    expect(addRoutes).toHaveBeenCalledWith([
      { condition: { urlPattern: '/api/*' }, source: 'network' },
      { condition: { urlPattern: '/socket.io/*' }, source: 'network' },
    ]);
  });

  it('a refused route never fails the install (the new version must still arrive)', async () => {
    const waits: Promise<unknown>[] = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    workerOf().install!({ addRoutes: vi.fn(async () => { throw new TypeError('unsupported'); }), waitUntil: (promise: Promise<unknown>) => waits.push(promise) });

    await expect(Promise.all(waits)).resolves.toBeDefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('a browser without static routing installs as before', async () => {
    const waits: Promise<unknown>[] = [];

    workerOf().install!({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });

    await expect(Promise.all(waits)).resolves.toBeDefined();
  });
});

/** José 17/12: the installed PWA showed the phone's still icon while the page waited for the network. */
describe('opening the installed app', () => {
  function navigatingWorker(saved: Response | undefined, network: () => Promise<Response>) {
    const handlers: Record<string, Handler> = {};
    const self = { addEventListener: (type: string, handler: Handler) => { handlers[type] = handler; }, location: { origin: 'https://obrix.constroad.com' }, registration: {}, clients: {} };
    const put = vi.fn(async () => undefined);
    const caches = { match: async () => saved, open: async () => ({ put }), keys: async () => [] };
    new Function('self', 'caches', 'fetch', 'Request', script)(self, caches, vi.fn(network), class {});
    return { handlers, put };
  }
  const navigate = (handlers: Record<string, Handler>) => {
    let answer: Promise<Response> | undefined;
    const behind: Promise<unknown>[] = [];
    handlers.fetch!({ request: { method: 'GET', url: 'https://obrix.constroad.com/c/1', mode: 'navigate' }, respondWith: (response: Promise<Response>) => (answer = response), waitUntil: (work: Promise<unknown>) => behind.push(work) });
    return { answer: answer!, behind };
  };

  it('the saved app answers at once and the network refreshes it behind', async () => {
    const { handlers, put } = navigatingWorker(new Response('saved'), async () => new Response('fresh'));
    const { answer, behind } = navigate(handlers);
    expect(await (await answer).text()).toBe('saved');
    await Promise.all(behind);
    expect(put).toHaveBeenCalled();
  });

  it('without a saved app it goes to the network', async () => {
    const { handlers } = navigatingWorker(undefined, async () => new Response('fresh'));
    expect(await (await navigate(handlers).answer).text()).toBe('fresh');
  });
});

/** Offline E2E 22/12: a cold start without signal lost the theme and the boot watchdog, the two scripts outside `/assets/`. */
describe('the shell scripts outside /assets/', () => {
  function scriptWorker(saved: Response | undefined, network: () => Promise<Response>, shell = '<html><script src="/tema-inicial.js"></script><script src="/arranque.js"></script><script src="/assets/index-a1.js"></script></html>') {
    const handlers: Record<string, Handler> = {};
    const self = { addEventListener: (type: string, handler: Handler) => { handlers[type] = handler; }, location: { origin: 'https://obrix.constroad.com' }, registration: {}, clients: {} };
    const put = vi.fn(async () => undefined);
    const addAll = vi.fn(async () => undefined);
    const caches = { match: async () => saved, open: async () => ({ put, addAll }), keys: async () => [] };
    const fetchOf = vi.fn(async (request: unknown) => (typeof request === 'object' && request && (request as { url?: string }).url === '/' ? new Response(shell) : network()));
    new Function('self', 'caches', 'fetch', 'Request', script)(self, caches, fetchOf, class { constructor(readonly url: string) {} });
    return { handlers, addAll, put };
  }
  const ask = (handlers: Record<string, Handler>, path: string) => {
    let answer: Promise<Response> | undefined;
    handlers.fetch!({ request: { method: 'GET', url: `https://obrix.constroad.com${path}`, mode: 'no-cors' }, respondWith: (response: Promise<Response>) => (answer = response), waitUntil: () => undefined });
    return answer;
  };

  it('the install keeps them with the app', async () => {
    const { handlers, addAll } = scriptWorker(undefined, async () => new Response(''));
    const waits: Promise<unknown>[] = [];
    handlers.install!({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    await Promise.all(waits);
    expect(addAll).toHaveBeenCalledWith(['/tema-inicial.js', '/arranque.js', '/assets/index-a1.js']);
  });

  it('without signal the kept one answers', async () => {
    const { handlers } = scriptWorker(new Response('kept'), async () => { throw new TypeError('offline'); });
    expect(await (await ask(handlers, '/arranque.js')!).text()).toBe('kept');
  });

  it('with signal the network answers and refreshes the kept one', async () => {
    const { handlers, put } = scriptWorker(new Response('kept'), async () => new Response('fresh'));
    expect(await (await ask(handlers, '/tema-inicial.js')!).text()).toBe('fresh');
    expect(put).toHaveBeenCalled();
  });

  it('the worker itself is never kept', () => {
    const { handlers } = scriptWorker(undefined, async () => new Response(''));
    expect(ask(handlers, '/sw.js')).toBeUndefined();
  });
});

/** José 30/12: a Drive PDF's page 1 opens at once and without signal once seen; a deploy does not drop it. */
describe('the Drive PDF previews', () => {
  function previewWorker(kept: Response | undefined, network: () => Promise<Response>) {
    const handlers: Record<string, Handler> = {};
    const self = { addEventListener: (type: string, handler: Handler) => { handlers[type] = handler; }, location: { origin: 'https://obrix.constroad.com' }, registration: {}, clients: {} };
    const put = vi.fn(async () => undefined);
    const opened: string[] = [];
    const caches = { open: async (name: string) => { opened.push(name); return { match: async () => kept, put, keys: async () => [], delete: async () => true }; }, keys: async () => [] };
    const fetchOf = vi.fn(network);
    new Function('self', 'caches', 'fetch', 'Request', script)(self, caches, fetchOf, class {});
    return { handlers, put, opened, fetchOf };
  }
  const ask = (handlers: Record<string, Handler>) => {
    let answer: Promise<Response> | undefined;
    handlers.fetch!({ request: { method: 'GET', url: 'https://obrix.constroad.com/media/drive-preview/0123abcd?u=x', mode: 'no-cors' }, respondWith: (response: Promise<Response>) => (answer = response), waitUntil: () => undefined });
    return answer!;
  };

  it('the kept preview answers without the network, from a cache that outlives versions', async () => {
    const { handlers, opened, fetchOf } = previewWorker(new Response('kept'), async () => { throw new TypeError('offline'); });
    expect(await (await ask(handlers)).text()).toBe('kept');
    expect(fetchOf).not.toHaveBeenCalled();
    expect(opened).toEqual(['obrix-drive-previews']);
  });

  it('the first view comes from the network and is kept; a failure is not', async () => {
    const drawn = previewWorker(undefined, async () => new Response('jpeg'));
    expect(await (await ask(drawn.handlers)).text()).toBe('jpeg');
    expect(drawn.put).toHaveBeenCalledTimes(1);
    const failed = previewWorker(undefined, async () => new Response('', { status: 404 }));
    expect((await ask(failed.handlers)).status).toBe(404);
    expect(failed.put).not.toHaveBeenCalled();
  });
});

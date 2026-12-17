import { vi } from 'vitest';

/** jsdom has no Cache Storage, and its Blob does not fit Node's Response: both, in memory. */
export function fakeCaches() {
  const stores = new Map<string, Map<string, FakeResponse>>();
  class FakeResponse {
    readonly headers: Headers;
    constructor(readonly body: Blob | string, init: { headers?: Record<string, string> } = {}) {
      this.headers = new Headers(init.headers);
    }
    json = async (): Promise<unknown> => JSON.parse(this.body as string);
    blob = async (): Promise<Blob> => this.body as Blob;
  }
  const open = vi.fn(async (name: string) => {
    const store = stores.get(name) ?? new Map<string, FakeResponse>();
    stores.set(name, store);
    return { put: async (url: string, response: FakeResponse) => void store.set(url, response), keys: async () => [...store.keys()].map((url) => ({ url })), match: async (asked: { url: string } | string) => store.get(typeof asked === 'string' ? asked : asked.url), delete: async (url: string) => store.delete(url) };
  });
  vi.stubGlobal('Response', FakeResponse);
  vi.stubGlobal('caches', { open, delete: async (name: string) => stores.delete(name) });
  return { open, kept: () => [...stores.values()].flatMap((store) => [...store.keys()].map((url) => decodeURIComponent(url.split('/__unsent/')[1]!))) };
}

/**
 * Unsent work that has to outlive the page, files included, in the browser's Cache Storage: it is
 * not the local base, so it answers when that one does not (José 16/12). One entry per key.
 * **Never throws**: `keepAside` says whether it was kept, and who asked warns the person
 * (`unsavedWork`). The worker only clears caches of its own name (`public/sw.js`).
 */
export type AsideEntry = { key: string; info: unknown; blob: Blob | null };

const storeOf = (baseName: string) => `obrix-unsent-${baseName}`;
const PATH = '/__unsent/';
const urlOf = (key: string) => new URL(`${PATH}${encodeURIComponent(key)}`, location.origin).href;
const keyOf = (url: string) => decodeURIComponent(new URL(url).pathname.slice(PATH.length));
/** With a file, what goes beside it travels in a header; without one it is the body. */
const INFO_HEADER = 'x-info';

/** The writes of one key go one after the other: the last one asked for is the one that stays. */
const tails = new Map<string, Promise<unknown>>();
function inOrder<T>(baseName: string, key: string, task: () => Promise<T>): Promise<T> {
  const id = `${baseName} ${key}`;
  const done = (tails.get(id) ?? Promise.resolve()).then(task, task);
  tails.set(id, done);
  void done.catch(() => undefined).then(() => tails.get(id) === done && tails.delete(id));
  return done;
}

export async function keepAside(baseName: string, key: string, info: unknown, blob: Blob | null = null): Promise<boolean> {
  try {
    const json = JSON.stringify(info);
    const entry = blob ? new Response(blob, { headers: { [INFO_HEADER]: encodeURIComponent(json) } }) : new Response(json);
    await inOrder(baseName, key, async () => (await caches.open(storeOf(baseName))).put(urlOf(key), entry));
    return true;
  } catch (error) {
    console.warn('[unsent] the browser did not keep it:', error instanceof Error ? error.message : error);
    return false;
  }
}

/** `prefix`: only those keys, so nobody reads files it did not ask for. */
export async function readAside(baseName: string, prefix = ''): Promise<AsideEntry[]> {
  try {
    const store = await caches.open(storeOf(baseName));
    const entries = await Promise.all((await store.keys()).filter((request) => keyOf(request.url).startsWith(prefix)).map(async (request) => entryOf(request.url, await store.match(request))));
    return entries.flatMap((entry) => entry ?? []);
  } catch {
    return [];
  }
}

/** One entry; `null` when there is none. */
export async function readOneAside(baseName: string, key: string): Promise<AsideEntry | null> {
  try {
    return await entryOf(urlOf(key), await (await caches.open(storeOf(baseName))).match(urlOf(key)));
  } catch {
    return null;
  }
}

/** The keys alone, without reading what they hold. */
export async function asideKeys(baseName: string): Promise<string[]> {
  try {
    return (await (await caches.open(storeOf(baseName))).keys()).map((request) => keyOf(request.url));
  } catch {
    return [];
  }
}

async function entryOf(url: string, response: Response | undefined): Promise<AsideEntry | null> {
  if (!response) return null;
  try {
    const header = response.headers.get(INFO_HEADER);
    if (header === null) return { key: keyOf(url), info: await response.json(), blob: null };
    return { key: keyOf(url), info: JSON.parse(decodeURIComponent(header)), blob: await response.blob() };
  } catch {
    return null;
  }
}

export async function dropAside(baseName: string, key: string): Promise<void> {
  try {
    await inOrder(baseName, key, async () => (await caches.open(storeOf(baseName))).delete(urlOf(key)));
  } catch {
    // No store: there was nothing kept either.
  }
}

/** On sign-out: it belonged to who left. */
export async function forgetAside(baseName: string): Promise<void> {
  try {
    await caches.delete(storeOf(baseName));
  } catch {
    // Nothing kept that could be removed.
  }
}

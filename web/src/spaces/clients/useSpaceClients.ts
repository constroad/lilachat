import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ClientRecord, SpaceClient } from '@lilachat/shared';
import { api } from '../../api';
import { baseDe, ignoreClosedBase, usableBase } from '../../local/baseLocal';

/**
 * The space's client channels (pending 21, §157): `GET
 * /api/workspaces/:id/clients`, only the ones whose private channel I am in.
 * Asked again when the space or its chat ids change (a new client channel
 * appears in the list), never on a timer. The conversation reads its client
 * from the same store to show the banner and «Servicios».
 */
let bySpace = new Map<string, readonly SpaceClient[]>();
let byChat = new Map<string, SpaceClient>();
/** Spaces the server answered in this page: a kept copy never replaces them. */
const liveSpaces = new Set<string>();
/** Whose kept clients are in memory: another person in this browser starts empty. */
let keptOf: string | null = null;
let keptRead: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
const KEPT_PREFIX = 'space-clients:';

function publish(clients: readonly SpaceClient[], spaceId: string, live: boolean) {
  if (!live && liveSpaces.has(spaceId)) return;
  if (live) liveSpaces.add(spaceId);
  bySpace = new Map(bySpace).set(spaceId, clients);
  byChat = new Map([...bySpace.values()].flat().map((client) => [client.chat_id, client]));
  listeners.forEach((listener) => listener());
}

/**
 * The clients go to the person's own base too (Portal E2E 22/12: the PWA reopened without signal drew a client
 * channel as a plain group, padlock and no «Servicios», and the report draft could not be reached). Logout deletes
 * that base whole. Like the APK's `hydrateClientsFromDisk`.
 */
async function keepClients(userId: string, spaceId: string, clients: readonly SpaceClient[]): Promise<void> {
  const base = await usableBase(baseDe(userId));
  await base.meta.put({ clave: KEPT_PREFIX + spaceId, valor: clients }).catch(ignoreClosedBase);
}

/**
 * One read per person, and whoever asks while it runs waits for the same one (E2E 31/12: the list asked twice as its
 * chats arrived, the second call returned at once with nothing read yet, and the PWA opened cold lost «Clientes»).
 */
function readKept(userId: string): Promise<void> {
  if (keptOf === userId) return keptRead;
  if (keptOf !== null) forgetKeptClients();
  keptOf = userId;
  keptRead = loadKept(userId);
  return keptRead;
}

async function loadKept(userId: string): Promise<void> {
  const base = await usableBase(baseDe(userId));
  const rows = await base.meta.where('clave').startsWith(KEPT_PREFIX).toArray().catch(() => []);
  if (keptOf !== userId) return;
  rows.forEach((row) => Array.isArray(row.valor) && publish(row.valor as SpaceClient[], row.clave.slice(KEPT_PREFIX.length), false));
}

function answered(userId: string | undefined, spaceId: string, clients: readonly SpaceClient[]) {
  publish(clients, spaceId, true);
  if (userId) void keepClients(userId, spaceId, clients).catch(() => undefined);
}

/** A new page, or another person: nothing of the last one stays in memory. */
export function forgetKeptClients(): void {
  bySpace = new Map();
  byChat = new Map();
  liveSpaces.clear();
  keptOf = null;
  keptRead = Promise.resolve();
  listeners.forEach((listener) => listener());
}

const clientsOf = (jwt: string, spaceId: string, signal: AbortSignal) => api<{ clients: SpaceClient[] }>(`/workspaces/${spaceId}/clients`, { jwt, signal });
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useClientOfChat(chatId: string): SpaceClient | null {
  return useSyncExternalStore(subscribe, () => byChat.get(chatId) ?? null);
}

/**
 * A channel open with no space list on screen (the phone after a reload, E2E 12/11): only the list
 * asked for the clients, so the channel lost «Cuenta» and «Servicios». It asks its space once.
 */
export function useClientsOfChannelSpace(jwt: string | undefined, spaceId: string | undefined, channel: boolean, userId?: string): void {
  useEffect(() => {
    if (!channel || !spaceId || liveSpaces.has(spaceId)) return undefined;
    if (userId) void readKept(userId);
    if (!jwt) return undefined;
    const controller = new AbortController();
    void clientsOf(jwt, spaceId, controller.signal).then((response) => {
      if (!controller.signal.aborted && response.ok) answered(userId, spaceId, response.data.clients);
    });
    return () => controller.abort();
  }, [jwt, spaceId, channel, userId]);
}

/** `null` while the first answer is on its way; without one, what was kept (a cold start without signal), or none. */
export function useSpaceClients(jwt: string | undefined, spaceId: string, chatsKey: string, userId?: string): SpaceClient[] | null {
  const [clients, setClients] = useState<SpaceClient[] | null>(null);
  useEffect(() => {
    setClients(null);
  }, [spaceId]);
  useEffect(() => {
    // With no token the server is not asked. Signed out, an empty list; signed in with no connection (the web's
    // token comes from the server: a cold start offline has none, E2E 31/12), what was kept.
    if (!jwt) {
      if (!userId) return setClients([]);
      let current = true;
      void readKept(userId).then(() => {
        if (current) setClients([...(bySpace.get(spaceId) ?? [])]);
      });
      return () => {
        current = false;
      };
    }
    const controller = new AbortController();
    const kept = userId ? readKept(userId) : Promise.resolve();
    void clientsOf(jwt, spaceId, controller.signal).then(async (response) => {
      if (controller.signal.aborted) return;
      if (response.ok) {
        setClients(response.data.clients);
        answered(userId, spaceId, response.data.clients);
        return;
      }
      await kept;
      if (!controller.signal.aborted) setClients([...(bySpace.get(spaceId) ?? [])]);
    });
    return () => controller.abort();
  }, [jwt, spaceId, chatsKey, userId]);
  return clients;
}

/** The records of a client's services (informes, quotes, payments), asked when «Servicios» opens; `null` while loading. */
export function useClientRecords(jwt: string | undefined, spaceId: string | undefined, clientId: string | undefined): ClientRecord[] | null {
  const [records, setRecords] = useState<ClientRecord[] | null>(null);
  useEffect(() => {
    setRecords(null);
    if (!jwt || !spaceId || !clientId) return;
    const controller = new AbortController();
    void api<{ records: ClientRecord[] }>(`/workspaces/${spaceId}/clients/${encodeURIComponent(clientId)}/records`, { jwt, signal: controller.signal }).then((response) => {
      if (!controller.signal.aborted) setRecords(response.ok ? response.data.records : []);
    });
    return () => controller.abort();
  }, [jwt, spaceId, clientId]);
  return records;
}

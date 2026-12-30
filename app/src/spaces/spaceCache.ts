import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { forgetWorkMaps, applyMyReads, createSessionCache, requestFor, type ActivityItem, type AgendaEvent, type CallHistoryEntry, type ActivityType, type CacheEntry, type ClientChannel, type ClientWorkspaceMember, type SpaceClient, type SessionCache, type SpaceAppDirectory } from '@lilachat/shared';
import { entryWhileHeld, type ShownEntry } from './heldEntry';
import type { JsonResult } from '../api/jsonCall';
import type { ChatSummary } from '../api/client';
import { appDirectory, spaceActivity, spaceChannels, spaceChats, spaceMembers } from './spacesApi';

/**
 * What a company space's screens already saw, painted at once and refreshed
 * behind (José, 22/10: Directorio, Menciones, Canales and Miembros showed
 * «cargando» each time). The engine is `shared/sessionCache.ts`; here go the
 * phone's disk (AsyncStorage, writes gathered per key), the prefetch when a
 * space opens, and forgetting a space (logout, or access removed: its
 * directory must not stay on the phone). Keys are `<spaceId>:<what>`.
 */
const MAX_AGE_MS = 30_000;
const DISK_PREFIX = 'lilachat:space-cache:';
const SAVE_DELAY_MS = 800;
/** Where a space's own copies live on disk; anything under it goes with `forgetSpace` and logout. */
export const spaceDiskKey = (key: string): string => `${DISK_PREFIX}${key}`;

export type ActivityPage = { items: ActivityItem[]; unread: { mentions: number; threads: number } };
export type MemberLists = Record<'active' | 'pending' | 'invited' | 'deactivated', ClientWorkspaceMember[]>;
/** A space's list and its «Hilos» / «Menciones» chips, which come with it (22/10). */
export type SpaceChatsPage = { chats: ChatSummary[]; activity: { mentions: number; threads: number } };

const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
function saveLater(key: string, value: unknown, fetchedAt: number): void {
  const timer = saveTimers.get(key);
  if (timer) clearTimeout(timer);
  saveTimers.set(key, setTimeout(() => {
    saveTimers.delete(key);
    AsyncStorage.setItem(`${DISK_PREFIX}${key}`, JSON.stringify({ value, fetchedAt })).catch(() => undefined);
  }, SAVE_DELAY_MS));
}

const cacheOf = <T,>() => createSessionCache<T>({ maxAgeMs: MAX_AGE_MS, onSave: saveLater });
export const membersCache = cacheOf<ClientWorkspaceMember[]>();
export const memberListsCache = cacheOf<MemberLists>();
export const activityCache = cacheOf<ActivityPage>();
export const channelsCache = cacheOf<ClientChannel[]>();
export const spaceChatsCache = cacheOf<SpaceChatsPage>();
/** The space's client channels: the list needs them for its first paint, so they come from disk like the chats (04/11). */
export const clientsCache = cacheOf<SpaceClient[]>();
/** The space's apps (R158, design e-24): the list's «Apps», the directory and the head of a 1:1 with an app read the same copy. */
export const appDirectoryCache = cacheOf<SpaceAppDirectory>();
/** «Llamadas» (José 16/12): my call lines and what is scheduled. Not a space's, but it leaves the phone with them at logout. */
export type CallsPage = { calls: CallHistoryEntry[]; scheduled: AgendaEvent[] };
export const callsCache = cacheOf<CallsPage>();
const ALL: SessionCache<unknown>[] = [membersCache, memberListsCache, activityCache, channelsCache, spaceChatsCache, clientsCache, appDirectoryCache, callsCache] as SessionCache<unknown>[];

/**
 * The chats of my spaces this phone has seen: an event of one of them is not a
 * «new conversation» for the personal list, which used to reload itself for
 * every message of a channel (22/10).
 */
const spaceChatIds = new Set<string>();
export const isSpaceChat = (chatId: string): boolean => spaceChatIds.has(chatId);
const rememberSpaceChats = (page: SpaceChatsPage) => {
  for (const chat of page.chats) spaceChatIds.add(chat.id);
  return page;
};

/** A refusal becomes an error the cache keeps apart from what it shows. */
export function dataOf<T>(response: JsonResult<T>, fallback: string): T {
  if (!response.ok) throw new Error(response.message ?? fallback);
  return response.data;
}

export const fetchMembers = (jwt: string, spaceId: string) => async () => dataOf(await spaceMembers(jwt, spaceId), 'No se pudo cargar el directorio.').members;
export const fetchChannels = (jwt: string, spaceId: string) => async () => dataOf(await spaceChannels(jwt, spaceId), 'No se pudieron cargar los canales.').channels;
export const fetchActivity = (jwt: string, spaceId: string, type: ActivityType) => async () => dataOf(await spaceActivity(jwt, spaceId, { type }), 'No se pudo cargar la actividad.');
/** My reads heard on the socket: a load that left before one does not bring its «1» back (23/10). */
const myReads = new Map<string, number>();
export function rememberMyRead(chatId: string, seq: unknown): void {
  if (typeof seq === 'number' && seq > (myReads.get(chatId) ?? 0)) myReads.set(chatId, seq);
}

export const fetchSpaceChats = (jwt: string, spaceId: string) => async (): Promise<SpaceChatsPage> => {
  const page = dataOf(await spaceChats(jwt, spaceId), 'No se pudo cargar el espacio.');
  // A server before 22/10 sends the chips' counts apart.
  const activity = page.activity ?? dataOf(await spaceActivity(jwt, spaceId, { countsOnly: true }), 'No se pudo cargar la actividad.').unread;
  return rememberSpaceChats({ chats: applyMyReads(page.chats, myReads), activity });
};
export const appDirectoryKey = (spaceId: string) => `${spaceId}:apps`;
export const fetchAppDirectory = (jwt: string, spaceId: string) => async () => dataOf(await appDirectory(jwt, spaceId), 'No se pudieron cargar las apps.');
/** Someone joined, left or changed in the space: its directories refresh where they are open (`workspace.members.changed`). */
export function membersChanged(spaceId: string): void {
  membersCache.expire(`${spaceId}:members`);
  memberListsCache.expire(`${spaceId}:member-lists`);
}

const fromDisk = new Set<string>();
async function hydrateFromDisk<T>(cache: SessionCache<T>, key: string): Promise<void> {
  if (fromDisk.has(key)) return;
  fromDisk.add(key);
  const raw = await AsyncStorage.getItem(`${DISK_PREFIX}${key}`).catch(() => null);
  if (!raw) return;
  try {
    const saved = JSON.parse(raw) as { value: T; fetchedAt: number };
    cache.hydrate(key, saved.value, saved.fetchedAt);
    if (key.endsWith(':chats')) rememberSpaceChats(saved.value as SpaceChatsPage);
  } catch {
    // A broken copy on disk is just not used: the server answers anyway.
    AsyncStorage.removeItem(`${DISK_PREFIX}${key}`).catch(() => undefined);
  }
}

const NONE: CacheEntry<never> = Object.freeze({ loading: false });

/** The screen's data: what is cached at once, refreshed behind when old; `refresh` asks again now. */
const notHeld = () => false;

export function useCached<T>(cache: SessionCache<T>, key: string | null, fetcher: () => Promise<T>, active = true, held: () => boolean = notHeld): CacheEntry<T> & { refresh: () => void } {
  const latest = useRef({ key, fetcher });
  latest.current = { key, fetcher };
  const subscribe = useCallback((listener: () => void) => (key ? cache.subscribe(key, listener) : () => undefined), [cache, key]);
  // Held (a chat covers the list, plan 1, F4): the same entry while covered, the cache's on return.
  const shown = useRef<ShownEntry<CacheEntry<T>> | null>(null);
  const entry = useSyncExternalStore(subscribe, () => {
    shown.current = entryWhileHeld(held(), shown.current, key ?? '', key ? cache.get(key) : (NONE as CacheEntry<T>));
    return shown.current.entry;
  });
  useEffect(() => {
    if (!key || !active) return;
    const request = requestFor(latest.current, () => latest.current);
    void hydrateFromDisk(cache, key).then(() => cache.revalidate(key, request));
  }, [cache, key, active]);
  // Expired while open (members changed, 22/10): refreshed now, keeping what is shown.
  useEffect(() => {
    if (key && active && entry.fetchedAt === 0) void cache.revalidate(key, latest.current.fetcher);
  }, [cache, key, active, entry.fetchedAt]);
  const refresh = useCallback(() => {
    if (key) void cache.revalidate(key, latest.current.fetcher, { force: true });
  }, [cache, key]);
  return { ...entry, refresh };
}

/** Entering a space: its directory, mentions and channels are asked for once the screen is drawn. */
export function prefetchSpace(jwt: string, spaceId: string): void {
  // `requestIdleCallback`, not `InteractionManager`: RN deprecated it and it warned on every entry.
  requestIdleCallback(() => {
    void hydrateFromDisk(membersCache, `${spaceId}:members`).then(() => membersCache.revalidate(`${spaceId}:members`, fetchMembers(jwt, spaceId)));
    void hydrateFromDisk(activityCache, `${spaceId}:activity:mentions`).then(() => activityCache.revalidate(`${spaceId}:activity:mentions`, fetchActivity(jwt, spaceId, 'mentions')));
    void hydrateFromDisk(channelsCache, `${spaceId}:channels`).then(() => channelsCache.revalidate(`${spaceId}:channels`, fetchChannels(jwt, spaceId)));
  });
}

async function removeFromDisk(prefix: string): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys().catch(() => [] as readonly string[])).filter((key) => key.startsWith(`${DISK_PREFIX}${prefix}`));
  if (keys.length) await AsyncStorage.multiRemove(keys).catch(() => undefined);
}

/** Access removed or the space left: nothing of it stays, in memory or on disk. */
export function forgetSpace(spaceId: string): void {
  for (const cache of ALL) cache.drop(`${spaceId}:`);
  for (const key of [...fromDisk]) if (key.startsWith(`${spaceId}:`)) fromDisk.delete(key);
  void removeFromDisk(`${spaceId}:`);
}

/** Logout: whoever signs in next on this phone inherits no space. */
export async function forgetAllSpaces(): Promise<void> {
  for (const cache of ALL) cache.clear();
  fromDisk.clear();
  spaceChatIds.clear();
  forgetWorkMaps();
  await removeFromDisk('');
}

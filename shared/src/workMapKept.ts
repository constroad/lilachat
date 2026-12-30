import { loadWorkMap, reloadWorkMap, type WorkMap, type WorkMapState } from './workMap.js';
import type { ServiceMapResult } from './serviceMap.js';
import type { ChannelLinks } from './appActions.js';

/**
 * The work map opens from its kept copy (José 30/12: every visit to «Mapa» waited for a new Portal link and
 * Portal's answer, and without signal it waited for the failure first). The copy is shown at once; while it is
 * fresh nothing is asked; older, it is read again behind with the link it already has (a new public link is
 * one more form through Agentes); a failed read leaves the copy on screen. PURE: the APK keeps the copy on its
 * disk; the web draws the copy of this session and reuses the link (its disk copy lives in `keptWorkMap`).
 */
export type KeptWorkMap = { url: string; map: WorkMap | null; fetchedAt: number };

/** A map reopened this soon is not asked again: tapping between tabs never reloads it. */
export const WORK_MAP_FRESH_MS = 120_000;
/** Portal's map link lasts a day (`MAP_LINK_DAYS`); a copy older than this asks for a new one. */
export const WORK_MAP_LINK_MAX_AGE_MS = 20 * 3_600_000;

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null;
const isMapLike = (value: unknown): value is WorkMap => isFields(value) && Array.isArray(value.streets) && Array.isArray(value.works);

/** What a disk kept: the copy, or the bare map the APK kept before 30/12 (no link, never fresh). */
export function keptWorkMapOf(raw: unknown): KeptWorkMap | null {
  if (isMapLike(raw)) return { url: '', map: raw, fetchedAt: 0 };
  if (!isFields(raw) || typeof raw.url !== 'string' || typeof raw.fetchedAt !== 'number') return null;
  if (raw.map !== null && !isMapLike(raw.map)) return null;
  return { url: raw.url, map: raw.map, fetchedAt: raw.fetchedAt };
}

/** The copy as the screen draws it; its link only while Portal still honours it. */
export const keptStateOf = (kept: KeptWorkMap, now: number): WorkMapState =>
  ({ kind: 'ready', url: now - kept.fetchedAt < WORK_MAP_LINK_MAX_AGE_MS ? kept.url : '', map: kept.map });

const memory = new Map<string, KeptWorkMap>();
/** The copy of this session, so a remount draws at once without waiting for the disk. */
export const rememberWorkMap = (key: string, kept: KeptWorkMap): void => {
  memory.set(key, kept);
};
export const rememberedWorkMap = (key: string): KeptWorkMap | null => memory.get(key) ?? null;

type MapRead = (url: string) => Promise<{ ok: true; data: { map?: WorkMap | null } } | { ok: false; message?: string }>;

/** Read again with the link on screen; a new link only without one or when it fails. */
export const refreshWorkMap = (previous: WorkMapState, link: () => Promise<ServiceMapResult>, read: MapRead): Promise<WorkMapState> =>
  (previous.kind === 'ready' && previous.url ? reloadWorkMap(previous, link, read) : loadWorkMap(link, read));

export type OpenWorkMap = {
  kept: KeptWorkMap | null;
  now: number;
  link: () => Promise<ServiceMapResult>;
  read: MapRead;
  /** Each state to draw; the hook drops it when a newer question started. */
  show: (state: WorkMapState) => void;
  keep: (kept: KeptWorkMap) => void;
};

/** The copy at once; Portal behind when it is old; a failure only when there was no copy. */
export async function openWorkMap(input: OpenWorkMap): Promise<void> {
  const shown = input.kept ? keptStateOf(input.kept, input.now) : ({ kind: 'loading' } as const);
  input.show(shown);
  if (input.kept && input.now - input.kept.fetchedAt < WORK_MAP_FRESH_MS) return;
  const fresh = await refreshWorkMap(shown, input.link, input.read);
  if (fresh.kind === 'ready') {
    input.keep({ url: fresh.url, map: fresh.map, fetchedAt: input.now });
    input.show(fresh);
  } else if (!input.kept) {
    input.show(fresh);
  }
}

const madeLinks = new Map<string, { url: string; at: number }>();

/**
 * The channel's links with the map's link made once per service and day (José 30/12: each visit to «Mapa» made a
 * new public link through Agentes before reading the map). Only a link that came back is kept; a failure asks
 * again next time.
 */
export function withKeptMapLink(links: ChannelLinks, key: string, now: () => number = Date.now): ChannelLinks {
  return {
    ...links,
    map: async (target) => {
      const made = madeLinks.get(key);
      if (made && now() - made.at < WORK_MAP_LINK_MAX_AGE_MS) return { ok: true, url: made.url };
      const fresh = await links.map(target);
      if (fresh.ok) madeLinks.set(key, { url: fresh.url, at: now() });
      return fresh;
    },
  };
}

/** Leaving the session (or a test starting): no map nor link of before stays in memory. */
export function forgetWorkMaps(): void {
  memory.clear();
  madeLinks.clear();
}

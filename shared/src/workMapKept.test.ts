import { describe, expect, it, vi } from 'vitest';
import type { WorkMap, WorkMapState } from './workMap.js';
import { withKeptMapLink, keptStateOf, keptWorkMapOf, openWorkMap, rememberedWorkMap, rememberWorkMap, WORK_MAP_FRESH_MS, WORK_MAP_LINK_MAX_AGE_MS, type KeptWorkMap } from './workMapKept.js';

const MAP = { streets: [], scopes: [], progress: [], works: [{ id: 'w1', name: 'Imprimación', color: '#3b82f6' }], stages: [] } as WorkMap;
const NEWER = { ...MAP, works: [] } as WorkMap;
const NOW = 1_000_000_000;
const kept = (agoMs: number, url = 'https://constroad.com/public/service-report/abc'): KeptWorkMap => ({ url, map: MAP, fetchedAt: NOW - agoMs });
const reads = (map: WorkMap | null) => vi.fn(async () => ({ ok: true as const, data: { map } }));
const failing = () => vi.fn(async () => ({ ok: false as const, message: 'Sin señal' }));
const newLink = () => vi.fn(async () => ({ ok: true as const, url: 'https://constroad.com/public/service-report/new' }));

describe('keptWorkMapOf', () => {
  it('reads what the disk kept, and the APK copy before 30/12 (the bare map, no link)', () => {
    expect(keptWorkMapOf(kept(5))).toEqual(kept(5));
    expect(keptWorkMapOf(MAP)).toEqual({ url: '', map: MAP, fetchedAt: 0 });
  });
  it('anything else is no copy', () => {
    expect(keptWorkMapOf(null)).toBeNull();
    expect(keptWorkMapOf('x')).toBeNull();
    expect(keptWorkMapOf({ url: 3 })).toBeNull();
  });
});

describe('keptStateOf', () => {
  it('a copy is the map at once, with its link while the link still lives', () => {
    expect(keptStateOf(kept(5), NOW)).toEqual({ kind: 'ready', url: kept(5).url, map: MAP });
    expect(keptStateOf(kept(WORK_MAP_LINK_MAX_AGE_MS), NOW)).toEqual({ kind: 'ready', url: '', map: MAP });
  });
});

describe('openWorkMap', () => {
  it('shows the copy at once and asks nothing while it is fresh (José 30/12: it loaded on every visit)', async () => {
    // Arrange
    const show = vi.fn();
    const read = reads(NEWER);
    const link = newLink();
    // Act
    await openWorkMap({ kept: kept(WORK_MAP_FRESH_MS - 1), now: NOW, link, read, show, keep: vi.fn() });
    // Assert
    expect(show.mock.calls).toEqual([[{ kind: 'ready', url: kept(0).url, map: MAP }]]);
    expect(read).not.toHaveBeenCalled();
    expect(link).not.toHaveBeenCalled();
  });
  it('an older copy shows at once, then the map is read again with the same link, no new one', async () => {
    // Arrange
    const show = vi.fn();
    const keep = vi.fn();
    const read = reads(NEWER);
    const link = newLink();
    // Act
    await openWorkMap({ kept: kept(WORK_MAP_FRESH_MS), now: NOW, link, read, show, keep });
    // Assert
    expect(show.mock.calls.map(([state]) => (state as WorkMapState).kind)).toEqual(['ready', 'ready']);
    expect(show.mock.calls[1]?.[0]).toEqual({ kind: 'ready', url: kept(0).url, map: NEWER });
    expect(read).toHaveBeenCalledWith(kept(0).url);
    expect(link).not.toHaveBeenCalled();
    expect(keep).toHaveBeenCalledWith({ url: kept(0).url, map: NEWER, fetchedAt: NOW });
  });
  it('without signal the copy stays on screen: no «loading», no failure (José 30/12: «sin internet no podré abrir el mapa»)', async () => {
    // Arrange
    const show = vi.fn();
    const keep = vi.fn();
    // Act
    await openWorkMap({ kept: kept(WORK_MAP_FRESH_MS * 10), now: NOW, link: failing(), read: failing(), show, keep });
    // Assert
    expect(show.mock.calls).toEqual([[{ kind: 'ready', url: kept(0).url, map: MAP }]]);
    expect(keep).not.toHaveBeenCalled();
  });
  it('a copy whose link died makes a new link', async () => {
    // Arrange
    const link = newLink();
    const read = reads(NEWER);
    const show = vi.fn();
    // Act
    await openWorkMap({ kept: kept(WORK_MAP_LINK_MAX_AGE_MS), now: NOW, link, read, show, keep: vi.fn() });
    // Assert
    expect(link).toHaveBeenCalledTimes(1);
    expect(show.mock.calls.at(-1)?.[0]).toEqual({ kind: 'ready', url: 'https://constroad.com/public/service-report/new', map: NEWER });
  });
  it('no copy: «loading», then the map or the failure', async () => {
    const show = vi.fn();
    await openWorkMap({ kept: null, now: NOW, link: newLink(), read: failing(), show, keep: vi.fn() });
    expect(show.mock.calls.map(([state]) => (state as WorkMapState).kind)).toEqual(['loading', 'failed']);
  });
});

describe('the copy in memory', () => {
  it('a map reopened in the same session is there without the disk', () => {
    rememberWorkMap('c1:s1', kept(1));
    expect(rememberedWorkMap('c1:s1')).toEqual(kept(1));
    expect(rememberedWorkMap('c1:s2')).toBeNull();
  });
});

describe('withKeptMapLink', () => {
  const linksOf = (map: () => Promise<{ ok: true; url: string } | { ok: false; message: string }>) => ({ can: () => true, open: vi.fn(), map: vi.fn(map) });
  const target = { kind: 'service' as const, clientId: 'c1', serviceId: 's1' };

  it('makes the map link once and gives it again on the next visit', async () => {
    // Arrange
    const links = linksOf(async () => ({ ok: true, url: 'https://constroad.com/public/service-report/one' }));
    const kept = withKeptMapLink(links, 'k-once', () => NOW);
    // Act
    await kept.map(target);
    const again = await withKeptMapLink(links, 'k-once', () => NOW + 1000).map(target);
    // Assert
    expect(again).toEqual({ ok: true, url: 'https://constroad.com/public/service-report/one' });
    expect(links.map).toHaveBeenCalledTimes(1);
  });
  it('an old link or a failure asks again', async () => {
    const links = linksOf(async () => ({ ok: false, message: 'No se pudo abrir el mapa.' }));
    await withKeptMapLink(links, 'k-fail', () => NOW).map(target);
    await withKeptMapLink(links, 'k-fail', () => NOW).map(target);
    expect(links.map).toHaveBeenCalledTimes(2);
    const good = linksOf(async () => ({ ok: true, url: 'https://constroad.com/public/service-report/two' }));
    await withKeptMapLink(good, 'k-old', () => NOW).map(target);
    await withKeptMapLink(good, 'k-old', () => NOW + WORK_MAP_LINK_MAX_AGE_MS).map(target);
    expect(good.map).toHaveBeenCalledTimes(2);
  });
});

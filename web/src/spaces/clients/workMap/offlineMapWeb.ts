import { useCallback, useEffect, useState } from 'react';
import { offlineGlyphUrls, offlineTileUrls, tileJsonUrlOf, tilesTemplateOf, WORK_MAP_STYLE, type OfflineBounds, type OfflinePackState } from '@lilachat/shared';

/**
 * «Bajar mapa para usar sin señal» on the web (José 30/12, same as the APK's pack): the base map's tiles of the work's
 * zone and the fonts go into the browser's Cache Storage, and the service worker answers them with no signal
 * (`public/sw.js`, `MAP_CACHE`). The TileJSON is kept too: without signal it names the release that was stored.
 */
export const MAP_CACHE = 'obrix-mapa-sin-senal';
type KeptDownload = { urls: string[]; bytes: number; at: string };
const recordKey = (serviceId: string) => `obrix.mapa-sin-senal.${serviceId}`;
const RECORD_PREFIX = 'obrix.mapa-sin-senal.';
/** Requests at once: the tile host is shared, and a phone's data link is narrow. */
const AT_ONCE = 6;

function readRecord(serviceId: string): KeptDownload | null {
  try {
    const raw = localStorage.getItem(recordKey(serviceId));
    return raw ? (JSON.parse(raw) as KeptDownload) : null;
  } catch {
    return null;
  }
}

/** The URLs every other work's download still needs: they stay when this one is deleted. */
function urlsOfOthers(serviceId: string): Set<string> {
  const urls = new Set<string>();
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key?.startsWith(RECORD_PREFIX) || key === recordKey(serviceId)) continue;
    try {
      (JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<KeptDownload>).urls?.forEach((url) => urls.add(url));
    } catch {
      // A broken record keeps nothing.
    }
  }
  return urls;
}

async function keep(cache: Cache, url: string): Promise<number> {
  const answer = await fetch(url, { mode: 'cors' });
  // A glyph range the font does not have answers 404: nothing to keep, and the map never asks for it twice.
  if (!answer.ok) return 0;
  const size = (await answer.clone().blob()).size;
  await cache.put(url, answer);
  return size;
}

export function useOfflineMapWeb(serviceId: string, area: OfflineBounds | null) {
  const [state, setState] = useState<OfflinePackState>(() => {
    const kept = readRecord(serviceId);
    return kept ? { kind: 'ready', bytes: kept.bytes, at: kept.at } : { kind: 'none' };
  });
  useEffect(() => {
    const kept = readRecord(serviceId);
    setState(kept ? { kind: 'ready', bytes: kept.bytes, at: kept.at } : { kind: 'none' });
  }, [serviceId]);
  const download = useCallback(async () => {
    const tileJsonUrl = tileJsonUrlOf(WORK_MAP_STYLE);
    if (!area || !tileJsonUrl || typeof caches === 'undefined') return setState({ kind: 'failed' });
    setState({ kind: 'downloading', percent: 0, bytes: 0 });
    try {
      const cache = await caches.open(MAP_CACHE);
      const tileJson = await fetch(tileJsonUrl, { mode: 'cors' });
      if (!tileJson.ok) throw new Error(`tilejson ${tileJson.status}`);
      const template = tilesTemplateOf(await tileJson.clone().json());
      if (!template) throw new Error('tilejson without tiles');
      await cache.put(tileJsonUrl, tileJson);
      const urls = [...offlineTileUrls(area, template), ...offlineGlyphUrls(WORK_MAP_STYLE.glyphs)];
      let done = 0;
      let bytes = 0;
      for (let start = 0; start < urls.length; start += AT_ONCE) {
        const sizes = await Promise.all(urls.slice(start, start + AT_ONCE).map((url) => keep(cache, url)));
        done += sizes.length;
        bytes += sizes.reduce((sum, size) => sum + size, 0);
        setState({ kind: 'downloading', percent: (done / urls.length) * 100, bytes });
      }
      const record: KeptDownload = { urls: [tileJsonUrl, ...urls], bytes, at: new Date().toISOString() };
      localStorage.setItem(recordKey(serviceId), JSON.stringify(record));
      setState({ kind: 'ready', bytes, at: record.at });
    } catch (failure) {
      console.warn('work map: offline download failed', failure instanceof Error ? failure.message.slice(0, 80) : 'unknown');
      setState({ kind: 'failed' });
    }
  }, [area, serviceId]);
  const remove = useCallback(async () => {
    const kept = readRecord(serviceId);
    localStorage.removeItem(recordKey(serviceId));
    setState({ kind: 'none' });
    if (!kept || typeof caches === 'undefined') return;
    const others = urlsOfOthers(serviceId);
    const cache = await caches.open(MAP_CACHE);
    await Promise.all(kept.urls.filter((url) => !others.has(url)).map((url) => cache.delete(url)));
  }, [serviceId]);
  return { state, download, remove };
}

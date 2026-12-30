import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import { OfflineManager, type OfflinePack, type OfflinePackStatus } from '@maplibre/maplibre-react-native';
import { offlineStyleWithTiles, packNeedsRefresh, tileJsonUrlOf, tilesTemplateOf, workMapStyleFor, OFFLINE_MAX_ZOOM, OFFLINE_MIN_ZOOM, WORK_MAP_STYLE, type MapStyle, type OfflineBounds, type OfflinePackState } from '@lilachat/shared';
import { BASE_URL } from '../../../api/client';
import { spaceDiskKey } from '../../spaceCache';

/**
 * The base map of a work kept on the phone (José 30/12: «debe funcionar incluso en offline»). MapLibre's offline pack
 * downloads the tiles and fonts of the work's padded box; the phone remembers which pack is the work's and the tile
 * template it came down with, so a map opened with no signal reads exactly those tiles.
 */
type PackRecord = { packId: string; tiles: string | null; bytes: number; at: string };

const recordKey = (serviceId: string) => spaceDiskKey(`offline-map:${serviceId}`);
/** The newest complete pack's tile template: what a map opened with no signal reads. */
const LATEST_TILES_KEY = spaceDiskKey('offline-map:tiles');
/** Our own copy of the style by address: the pack reads its tiles and fonts from it (`/api/work-map-style.json`). */
const PACK_STYLE_URL = `${BASE_URL}/api/work-map-style.json`;

async function readRecord(serviceId: string): Promise<PackRecord | null> {
  const raw = await AsyncStorage.getItem(recordKey(serviceId)).catch(() => null);
  try {
    return raw ? (JSON.parse(raw) as PackRecord) : null;
  } catch {
    return null;
  }
}

/** The release of the base map the TileJSON names today; null with no signal. */
async function currentTiles(): Promise<string | null> {
  const url = tileJsonUrlOf(WORK_MAP_STYLE);
  if (!url) return null;
  const answer = await fetch(url).catch(() => null);
  if (!answer?.ok) return null;
  return tilesTemplateOf(await answer.json().catch(() => null));
}

const isOffline = async () => {
  const network = await Network.getNetworkStateAsync().catch(() => null);
  return network ? network.isConnected === false || network.isInternetReachable === false : false;
};

/**
 * The style a map opens with, decided once: with no signal and a pack on the phone, the base map points at the pack's
 * own tiles (a TileJSON refreshed after the pack came down names a release the phone never stored). Null while deciding.
 */
export function useWorkMapStyle(dark: boolean): MapStyle | null {
  const [style, setStyle] = useState<MapStyle | null>(null);
  const darkAtOpen = useRef(dark);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const tiles = (await isOffline()) ? await AsyncStorage.getItem(LATEST_TILES_KEY).catch(() => null) : null;
      if (alive) setStyle(offlineStyleWithTiles(workMapStyleFor(darkAtOpen.current), tiles));
    })();
    return () => {
      alive = false;
    };
  }, []);
  return style;
}

const statusState = (status: OfflinePackStatus): OfflinePackState => ({ kind: 'downloading', percent: status.percentage, bytes: status.completedResourceSize });
const serviceOf = (pack: OfflinePack) => (typeof pack.metadata.serviceId === 'string' ? pack.metadata.serviceId : null);
const tilesOf = (pack: OfflinePack) => (typeof pack.metadata.tiles === 'string' ? pack.metadata.tiles : null);

/** The work's packs on the phone, the recorded one last: a pack whose download outlived the screen is found too. */
async function packsOfService(serviceId: string, recorded: string | undefined): Promise<OfflinePack[]> {
  const packs = await OfflineManager.getPacks().catch(() => [] as OfflinePack[]);
  const mine = packs.filter((pack) => serviceOf(pack) === serviceId);
  return [...mine.filter((pack) => pack.id !== recorded), ...mine.filter((pack) => pack.id === recorded)];
}

/**
 * «Bajar mapa para usar sin señal»: the pack of one work, its progress and size, and «Borrar». With signal and a new
 * weekly release of the base map, the pack comes down again; the old one stays until the new one is complete.
 */
export function useOfflinePack(serviceId: string, area: OfflineBounds | null) {
  const [state, setState] = useState<OfflinePackState>({ kind: 'none' });
  const listening = useRef(new Set<string>());
  const finish = useCallback(async (pack: OfflinePack, status: OfflinePackStatus) => {
    OfflineManager.removeListener(pack.id);
    listening.current.delete(pack.id);
    const kept = await readRecord(serviceId);
    const next: PackRecord = { packId: pack.id, tiles: tilesOf(pack), bytes: status.completedResourceSize, at: kept?.packId === pack.id ? kept.at : new Date().toISOString() };
    await AsyncStorage.setItem(recordKey(serviceId), JSON.stringify(next)).catch(() => undefined);
    if (next.tiles) await AsyncStorage.setItem(LATEST_TILES_KEY, next.tiles).catch(() => undefined);
    // The older packs of this work go only now that the new one is whole.
    for (const old of await packsOfService(serviceId, pack.id)) if (old.id !== pack.id) await OfflineManager.deletePack(old.id).catch(() => undefined);
    setState({ kind: 'ready', bytes: next.bytes, at: next.at });
  }, [serviceId]);
  const listen = useCallback(async (pack: OfflinePack) => {
    listening.current.add(pack.id);
    await OfflineManager.addListener(pack.id, (_pack, status) => {
      if (status.state === 'complete') void finish(pack, status);
      else setState(statusState(status));
    }, (_pack, failure) => {
      console.warn('work map: offline pack failed', failure.message.slice(0, 80));
      setState({ kind: 'failed' });
    });
  }, [finish]);
  const download = useCallback(async () => {
    if (!area) return;
    setState({ kind: 'downloading', percent: 0, bytes: 0 });
    const tiles = await currentTiles();
    const pack = await OfflineManager.createPack({ mapStyle: PACK_STYLE_URL, bounds: area, minZoom: OFFLINE_MIN_ZOOM, maxZoom: OFFLINE_MAX_ZOOM, metadata: { serviceId, tiles } }, () => undefined, () => undefined).catch((failure: Error) => {
      console.warn('work map: offline pack not created', failure.name);
      return null;
    });
    if (!pack) return setState({ kind: 'failed' });
    await listen(pack);
  }, [area, serviceId, listen]);
  const downloadNow = useRef(download);
  downloadNow.current = download;
  useEffect(() => {
    let alive = true;
    const watched = listening.current;
    void (async () => {
      const kept = await readRecord(serviceId);
      const pack = (await packsOfService(serviceId, kept?.packId)).at(-1);
      if (!alive) return;
      if (!pack) return void (kept ? AsyncStorage.removeItem(recordKey(serviceId)).catch(() => undefined) : undefined);
      const status = await pack.status().catch(() => null);
      if (!alive || !status) return;
      if (status.state !== 'complete') {
        setState(statusState(status));
        await listen(pack);
        return void pack.resume().catch(() => undefined);
      }
      await finish(pack, status);
      if (alive && packNeedsRefresh(tilesOf(pack), await currentTiles())) await downloadNow.current();
    })();
    return () => {
      alive = false;
      for (const id of watched) OfflineManager.removeListener(id);
      watched.clear();
    };
  }, [serviceId, listen, finish]);
  const remove = useCallback(async () => {
    for (const pack of await packsOfService(serviceId, undefined)) await OfflineManager.deletePack(pack.id).catch(() => undefined);
    await AsyncStorage.removeItem(recordKey(serviceId)).catch(() => undefined);
    setState({ kind: 'none' });
  }, [serviceId]);
  return { state, download, remove };
}

import type { WorkMap, WorkMapPoint } from './workMap.js';
import { mapMarksBounds } from './workMapMarks.js';
import { observationsBounds } from './workMapObservations.js';
import type { MapStyle } from './workMapStyle.js';

/**
 * The base map of a work kept on the phone (José 30/12: it has to work with no signal). The area is the box of the
 * tramos and drawings, padded so the walk to the road is on it too. The APK hands it to MapLibre's offline pack; the
 * web downloads the same tiles into its service worker. PURE.
 */
export type OfflineBounds = [west: number, south: number, east: number, north: number];

/** Metres added around the work: the camp, the access road and a bit of the town. */
export const OFFLINE_PAD_M = 400;
/** From the whole district (12) down to the street (18); past the source's last zoom the map overzooms. */
export const OFFLINE_MIN_ZOOM = 12;
export const OFFLINE_MAX_ZOOM = 18;
/** OpenFreeMap's planet ends at 14 (its TileJSON `maxzoom`): deeper zooms draw those tiles bigger. */
export const OFFLINE_SOURCE_MAX_ZOOM = 14;
/** The fonts the map writes with (`workMapStyle`, the pins and the stations). */
export const OFFLINE_FONTS = ['Noto Sans Bold', 'Noto Sans Regular'] as const;
/** Latin and Spanish, punctuation («–», «…»), arrows («→») and shapes («●» of the stations). */
export const OFFLINE_GLYPH_RANGES = ['0-255', '256-511', '8192-8447', '8448-8703', '9472-9727'] as const;

const METERS_PER_DEG_LAT = 111_195;
const metersPerDegLng = (lat: number) => METERS_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);

type Box = [[number, number], [number, number]];
const boxOfPoints = (points: WorkMapPoint[]): Box | null => {
  if (!points.length) return null;
  const [lngs, lats] = [points.map((point) => point.lng), points.map((point) => point.lat)];
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
};

/** The padded box of everything drawn on the work; null when nothing is. */
export function offlineAreaOf(map: Pick<WorkMap, 'streets' | 'marks' | 'observations'>, padM = OFFLINE_PAD_M): OfflineBounds | null {
  const boxes = [boxOfPoints(map.streets.flatMap((street) => street.line)), mapMarksBounds(map.marks ?? []), observationsBounds(map.observations ?? [])].filter((box): box is Box => Boolean(box));
  if (!boxes.length) return null;
  const west = Math.min(...boxes.map((box) => box[0][0]));
  const south = Math.min(...boxes.map((box) => box[0][1]));
  const east = Math.max(...boxes.map((box) => box[1][0]));
  const north = Math.max(...boxes.map((box) => box[1][1]));
  const padLat = padM / METERS_PER_DEG_LAT;
  const padLng = padM / metersPerDegLng(Math.max(Math.abs(south), Math.abs(north)));
  return [west - padLng, south - padLat, east + padLng, north + padLat];
}

const decimal = (value: number, digits = 1) => value.toFixed(digits).replace('.', ',');

/** «2,9 × 3,1 km»: west to east by south to north. */
export function offlineAreaLabel([west, south, east, north]: OfflineBounds): string {
  const middle = (south + north) / 2;
  return `${decimal(((east - west) * metersPerDegLng(middle)) / 1000)} × ${decimal(((north - south) * METERS_PER_DEG_LAT) / 1000)} km`;
}

/** The tile template of a TileJSON (OpenFreeMap names each weekly release in it); null when it carries none. */
export function tilesTemplateOf(tileJson: unknown): string | null {
  if (!tileJson || typeof tileJson !== 'object') return null;
  const tiles = (tileJson as { tiles?: unknown }).tiles;
  return Array.isArray(tiles) && typeof tiles[0] === 'string' ? tiles[0] : null;
}

const tileX = (lng: number, zoom: number) => Math.floor(((lng + 180) / 360) * 2 ** zoom);
const tileY = (lat: number, zoom: number) => {
  const radians = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) * 2 ** zoom);
};

/** Every tile URL of the box, zoom by zoom, up to the source's last zoom. */
export function offlineTileUrls([west, south, east, north]: OfflineBounds, template: string, minZoom = OFFLINE_MIN_ZOOM, maxZoom = OFFLINE_SOURCE_MAX_ZOOM): string[] {
  const urls: string[] = [];
  for (let zoom = minZoom; zoom <= Math.min(maxZoom, OFFLINE_SOURCE_MAX_ZOOM); zoom += 1) {
    for (let x = tileX(west, zoom); x <= tileX(east, zoom); x += 1) {
      for (let y = tileY(north, zoom); y <= tileY(south, zoom); y += 1) urls.push(template.replace('{z}', String(zoom)).replace('{x}', String(x)).replace('{y}', String(y)));
    }
  }
  return urls;
}

/** The glyph files the map asks for while writing its names, both fonts. */
export const offlineGlyphUrls = (template: string): string[] =>
  OFFLINE_FONTS.flatMap((font) => OFFLINE_GLYPH_RANGES.map((range) => template.replace('{fontstack}', encodeURIComponent(font)).replace('{range}', range)));

/** A new weekly release of the base map moves its tiles to new addresses: the pack has to come down again. */
export const packNeedsRefresh = (packTiles: string | null | undefined, currentTiles: string | null | undefined): boolean =>
  Boolean(packTiles && currentTiles && packTiles !== currentTiles);

/**
 * With no signal the map reads the pack's own tile addresses, not the TileJSON's: a TileJSON refreshed after the pack
 * came down points at a release the phone never stored. Every layer stays as it is.
 */
export function offlineStyleWithTiles(style: MapStyle, template: string | null | undefined): MapStyle {
  if (!template) return style;
  const sources = Object.fromEntries(Object.keys(style.sources).map((id) => [id, { type: 'vector' as const, tiles: [template], minzoom: 0, maxzoom: OFFLINE_SOURCE_MAX_ZOOM }]));
  return { ...style, sources };
}

/** The TileJSON of the base map: where the weekly release's tile template is read. */
export const tileJsonUrlOf = (style: MapStyle): string | null => Object.values(style.sources)[0]?.url ?? null;

/** What the phone knows of the work's pack. */
export type OfflinePackState =
  | { kind: 'none' }
  | { kind: 'downloading'; percent: number; bytes: number }
  | { kind: 'ready'; bytes: number; at: string }
  | { kind: 'failed' };

const KB = 1024;
const MB = KB * 1024;
/** «3,4 MB», or «801 KB» under a megabyte. */
export const bytesLabel = (bytes: number): string => (bytes >= MB ? `${decimal(bytes / MB)} MB` : `${Math.max(1, Math.round(bytes / KB))} KB`);

const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000;
const two = (value: number) => String(value).padStart(2, '0');
/** «30/12 10:00» in Lima, without Intl (Hermes builds a formatter per call). */
const limaStamp = (iso: string) => {
  const lima = new Date(new Date(iso).getTime() - LIMA_OFFSET_MS);
  return `${two(lima.getUTCDate())}/${two(lima.getUTCMonth() + 1)} ${two(lima.getUTCHours())}:${two(lima.getUTCMinutes())}`;
};

export function offlinePackText(state: OfflinePackState): { title: string; detail: string } {
  if (state.kind === 'downloading') return { title: `Bajando mapa… ${Math.floor(state.percent)} %`, detail: `${bytesLabel(state.bytes)} bajados` };
  if (state.kind === 'ready') return { title: 'Listo para usar sin señal', detail: `${bytesLabel(state.bytes)} · bajado el ${limaStamp(state.at)}` };
  if (state.kind === 'failed') return { title: 'No se pudo bajar el mapa', detail: 'Revisa tu conexión y vuelve a intentarlo.' };
  return { title: 'Aún no hay mapa guardado', detail: 'Baja el mapa de la zona para verlo en campo aunque no haya señal.' };
}

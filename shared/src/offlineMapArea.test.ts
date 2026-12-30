import { describe, expect, it } from 'vitest';
import type { WorkMap } from './workMap.js';
import { WORK_MAP_STYLE } from './workMapStyle.js';
import { tileJsonUrlOf, bytesLabel, offlineAreaOf, offlineAreaLabel, offlineGlyphUrls, offlinePackText, offlineStyleWithTiles, offlineTileUrls, packNeedsRefresh, tilesTemplateOf, OFFLINE_SOURCE_MAX_ZOOM } from './offlineMapArea.js';

/** José 30/12: the work map has to open in the field with no signal, its base map included. */
const METERS_PER_DEG_LAT = 111_195;
const map: Pick<WorkMap, 'streets' | 'marks' | 'observations'> = {
  streets: [
    { id: 't1', name: 'Tramo 1', line: [{ lat: -11.5455, lng: -77.1844 }, { lat: -11.5473, lng: -77.1902 }], lengthM: 702 },
    { id: 't4', name: 'Tramo 4', line: [{ lat: -11.5577, lng: -77.1969 }, { lat: -11.5645, lng: -77.2031 }], lengthM: 1151 },
  ],
  marks: [{ id: 'g1', type: 'giba', shape: { kind: 'symbol', at: { lat: -11.566, lng: -77.204 } } }],
  observations: [],
};

describe('offlineAreaOf', () => {
  it('is the box of the tramos and the drawings, padded on every side', () => {
    // Act
    const area = offlineAreaOf(map, 400)!;
    // Assert: [west, south, east, north], 400 m past the furthest point (the giba is the south-west corner).
    const [west, south, east, north] = area;
    expect(Math.round((-11.566 - south) * METERS_PER_DEG_LAT)).toBe(400);
    expect(Math.round((north - -11.5455) * METERS_PER_DEG_LAT)).toBe(400);
    expect(west).toBeLessThan(-77.204);
    expect(east).toBeGreaterThan(-77.1844);
  });

  it('nothing drawn: no area to download', () => {
    expect(offlineAreaOf({ streets: [], marks: [], observations: [] })).toBeNull();
  });

  it('says how big the area is', () => {
    expect(offlineAreaLabel(offlineAreaOf(map, 400)!)).toBe('2,9 × 3,1 km');
  });
});

describe('the tiles of the area (the web downloads them itself)', () => {
  it('the TileJSON gives the template; a broken one gives nothing', () => {
    expect(tilesTemplateOf({ tiles: ['https://tiles.openfreemap.org/planet/20261227_080001_pt/{z}/{x}/{y}.pbf'] })).toBe('https://tiles.openfreemap.org/planet/20261227_080001_pt/{z}/{x}/{y}.pbf');
    expect(tilesTemplateOf({ tiles: [] })).toBeNull();
    expect(tilesTemplateOf('nope')).toBeNull();
  });

  it('every tile of the box from the lowest zoom to the source maximum, no more', () => {
    // Act
    const urls = offlineTileUrls(offlineAreaOf(map, 400)!, 'https://t/{z}/{x}/{y}.pbf', 12);
    // Assert
    expect(urls.length).toBeGreaterThan(3);
    expect(urls.some((url) => url.startsWith(`https://t/${OFFLINE_SOURCE_MAX_ZOOM}/`))).toBe(true);
    expect(urls.some((url) => url.startsWith(`https://t/${OFFLINE_SOURCE_MAX_ZOOM + 1}/`))).toBe(false);
    expect(urls).toContain('https://t/12/1169/2180.pbf');
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('the glyphs of both fonts the map writes with, for Spanish, the dots and the arrows', () => {
    const urls = offlineGlyphUrls('https://f/{fontstack}/{range}.pbf');
    expect(urls).toContain('https://f/Noto%20Sans%20Bold/0-255.pbf');
    expect(urls).toContain('https://f/Noto%20Sans%20Regular/0-255.pbf');
    expect(urls).toContain('https://f/Noto%20Sans%20Bold/9472-9727.pbf');
  });
});

describe('packNeedsRefresh', () => {
  it('a new release of the base map makes the pack old; the same template or no news keeps it', () => {
    expect(packNeedsRefresh('https://t/v1/{z}/{x}/{y}.pbf', 'https://t/v2/{z}/{x}/{y}.pbf')).toBe(true);
    expect(packNeedsRefresh('https://t/v1/{z}/{x}/{y}.pbf', 'https://t/v1/{z}/{x}/{y}.pbf')).toBe(false);
    expect(packNeedsRefresh('https://t/v1/{z}/{x}/{y}.pbf', null)).toBe(false);
  });
});

describe('offlineStyleWithTiles', () => {
  it('points the base map at the downloaded tiles instead of the TileJSON, keeping every layer', () => {
    // Act
    const style = offlineStyleWithTiles(WORK_MAP_STYLE, 'https://t/v1/{z}/{x}/{y}.pbf');
    // Assert
    expect(style.sources.openmaptiles).toEqual({ type: 'vector', tiles: ['https://t/v1/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: OFFLINE_SOURCE_MAX_ZOOM });
    expect(style.layers).toEqual(WORK_MAP_STYLE.layers);
    expect(offlineStyleWithTiles(WORK_MAP_STYLE, null)).toBe(WORK_MAP_STYLE);
  });

  it('the TileJSON the online map reads its release from', () => {
    expect(tileJsonUrlOf(WORK_MAP_STYLE)).toBe('https://tiles.openfreemap.org/planet');
  });
});

describe('offlinePackText', () => {
  it('the sheet says what the pack is doing in plain words', () => {
    expect(bytesLabel(3_560_000)).toBe('3,4 MB');
    expect(bytesLabel(820_000)).toBe('801 KB');
    expect(offlinePackText({ kind: 'none' })).toEqual({ title: 'Aún no hay mapa guardado', detail: 'Baja el mapa de la zona para verlo en campo aunque no haya señal.' });
    expect(offlinePackText({ kind: 'downloading', percent: 45.4, bytes: 1_300_000 })).toEqual({ title: 'Bajando mapa… 45 %', detail: '1,2 MB bajados' });
    expect(offlinePackText({ kind: 'ready', bytes: 3_560_000, at: '2026-12-30T15:00:00.000Z' })).toEqual({ title: 'Listo para usar sin señal', detail: '3,4 MB · bajado el 30/12 10:00' });
    expect(offlinePackText({ kind: 'failed' })).toEqual({ title: 'No se pudo bajar el mapa', detail: 'Revisa tu conexión y vuelve a intentarlo.' });
  });
});

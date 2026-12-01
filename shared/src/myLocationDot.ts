/**
 * Where the phone is, as the blue dot of any map app (José 27/11: «Mi ubicación» moved the map but drew
 * nothing). Design ma02: a small blue dot with a white ring over a soft halo. PURE: APK and web paint it.
 */
export type LocatedPoint = { lat: number; lng: number };

type MyLocationFeature = { type: 'Feature'; properties: Record<string, never>; geometry: { type: 'Point'; coordinates: [number, number] } };
export type MyLocationCollection = { type: 'FeatureCollection'; features: MyLocationFeature[] };

export function myLocationCollection(point: LocatedPoint | null): MyLocationCollection {
  if (!point) return { type: 'FeatureCollection', features: [] };
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [point.lng, point.lat] } }] };
}

/** The design's location blue (#2563EB) and the ring's white, as HSL. */
const LOCATION_BLUE = 'hsl(221, 83%, 53%)';
const LOCATION_RING = 'hsl(0, 0%, 100%)';

/** The halo: a denser core of radius 8 and a faint ring out to 18, so it reads live on both maps. */
export const MY_LOCATION_HALO_PAINT = { 'circle-color': LOCATION_BLUE, 'circle-opacity': 0.35, 'circle-radius': 8, 'circle-stroke-color': LOCATION_BLUE, 'circle-stroke-opacity': 0.18, 'circle-stroke-width': 10 } as const;
export const MY_LOCATION_DOT_PAINT = { 'circle-color': LOCATION_BLUE, 'circle-radius': 4.5, 'circle-stroke-color': LOCATION_RING, 'circle-stroke-width': 1.8 } as const;

/** What a map knows about the location permission: unknown until it was read. */
export type LocatePermission = 'granted' | 'prompt' | 'denied' | 'unavailable' | 'unknown';
export type LocateIcon = 'crosshair' | 'crossed';

/** The locate button shows the plain crosshair (ma02); crossed out only once denied or with no location at all (José 01/12). */
export const locateIconFor = (permission: LocatePermission): LocateIcon => (permission === 'denied' || permission === 'unavailable' ? 'crossed' : 'crosshair');

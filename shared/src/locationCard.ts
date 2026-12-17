import { liveCaption, type LiveLocation } from './liveLocation.js';
import { accuracyLabel } from './sharedLocation.js';

/** The location card of the chat (prototype `out_o9/v5`, `.media`): the map from edge to edge, then one row and the buttons. */
export const LOCATION_CARD = { width: 260, mapHeight: 130, radius: 18 } as const;

/** The prototype's red pin, its tip on the point: the drop and its white dot. */
export const MAP_PIN = {
  viewBox: '-13 -20 26 34',
  width: 26,
  height: 34,
  path: 'M0 -20c-8 0-13 6-13 13 0 9 13 21 13 21s13-12 13-21c0-7-5-13-13-13z',
  dot: { cx: 0, cy: -7, r: 4.5 },
} as const;

/** OpenStreetMap has no dark tiles: in dark mode the map is turned over and softened, keeping its hues. */
export const DARK_MAP = { invert: 1, hueRotateDeg: 180, brightness: 0.85, contrast: 0.85, saturate: 0.5 } as const;

/** The two lines beside the time: what it is, and the one fact that helps most (until when, the address or how exact it is). */
export function locationCardWords(location: LiveLocation, now: Date, clock: (iso: string) => string): { title: string; line: string | null } {
  const live = liveCaption(location, now, clock);
  return {
    title: location.name || (live ? 'Ubicación en tiempo real' : 'Ubicación'),
    line: live ?? (location.address || accuracyLabel(location.accuracy) || null),
  };
}

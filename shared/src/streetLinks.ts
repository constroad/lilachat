import { haversineMeters } from '@constroad/shared/obra';
import { placeQueryOf, type PlaceAsk } from './placeSearch.js';
import type { WorkMapPoint } from './workMap.js';
import { setDrawMode, tapStreetDraft, type MapFrame, type TapFeatures } from './workStreetPick.js';
import type { StreetDraft } from './workStreetDraft.js';

/**
 * «Nuevo tramo» › «Pegar enlaces de Google Maps» (prototype «Mapa: Avance y Campo», José 30/12): the
 * links of where the street starts and ends. Each one gives a point (a long link here, a short one
 * through the server), the map shows both, and the roads under them pick the map's street: the
 * line follows the road between the two links, as if she had tapped them («Tocar la calle»).
 * With no map street there it stays a straight line by hand, both ends to drag. PURE: web and APK.
 */
export const STREET_LINK_TEXTS = {
  open: 'Pegar enlaces de Google Maps',
  help: 'En Google Maps mantén el dedo sobre la calle, toca «Compartir» y pega el enlace aquí.',
  start: 'Enlace del inicio',
  end: 'Enlace del fin',
  go: 'Ubicar en el mapa',
  finding: 'Buscando la calle…',
  missing: 'Falta el enlace.',
  notALink: 'Ese enlace no trae un punto. En Google Maps toca «Compartir» y copia el enlace.',
  samePoint: 'Los dos enlaces son el mismo punto. Pega el del fin de la calle.',
  tooFar: 'El inicio y el fin están a más de 5 km. Revisa los enlaces.',
  followed: 'La línea sigue la calle del mapa. Arrastra los aros si hace falta.',
  straight: 'No encontré la calle del mapa ahí: quedó en línea recta. Arrastra los aros o dibújala a mano.',
} as const;

/** Closer than this, both links are the same spot. */
const SAME_POINT_M = 5;
/** A tramo of a work fits in a few kilometres; farther, a link is from another place. */
const LINK_ENDS_MAX_M = 5000;

/** What the editor asks the map: frame these points, then hand back the roads under each, as a tap would. */
export type RoadProbe = { points: WorkMapPoint[]; onRoads: (roads: TapFeatures[]) => void };

export type LinkPoint = { ok: true; point: WorkMapPoint } | { ok: false; message: string };

/** The point a pasted link carries: coordinates here, a short link opened by the server. A name is not a link. */
export async function linkPointOf(raw: string, ask?: PlaceAsk): Promise<LinkPoint> {
  const text = raw.trim();
  if (!text) return { ok: false, message: STREET_LINK_TEXTS.missing };
  const query = placeQueryOf(text);
  if (query.kind === 'point') return { ok: true, point: query.point };
  if (query.kind !== 'short_link' || !ask) return { ok: false, message: STREET_LINK_TEXTS.notALink };
  const answer = await ask(query.url);
  if (!answer.ok) return { ok: false, message: answer.message };
  const first = answer.results[0];
  return first ? { ok: true, point: { lat: first.lat, lng: first.lng } } : { ok: false, message: STREET_LINK_TEXTS.notALink };
}

/** Two links on the same spot, or kilometres apart, are a mistake to fix before drawing. */
export function linkEndsProblem(start: WorkMapPoint, end: WorkMapPoint): string | null {
  const apartM = haversineMeters(start, end);
  if (apartM < SAME_POINT_M) return STREET_LINK_TEXTS.samePoint;
  return apartM > LINK_ENDS_MAX_M ? STREET_LINK_TEXTS.tooFar : null;
}

/** The box that shows both links. */
export const linkEndsFrame = (start: WorkMapPoint, end: WorkMapPoint): MapFrame => [
  [Math.min(start.lng, end.lng), Math.min(start.lat, end.lat)],
  [Math.max(start.lng, end.lng), Math.max(start.lat, end.lat)],
];

export type LinkedStreet = { draft: StreetDraft; frame: MapFrame; note: string };

/** What the roads under both links leave: the street, the box that shows it and what to say. Null without two readings. */
export function linkedStreet(draft: StreetDraft, roads: readonly TapFeatures[]): LinkedStreet | null {
  const [first, last] = [roads[0], roads.at(-1)];
  if (roads.length < 2 || !first || !last) return null;
  const made = streetFromLinkEnds(draft, first, last);
  return { draft: made.draft, frame: linkEndsFrame(first.tap, last.tap), note: made.followed ? STREET_LINK_TEXTS.followed : STREET_LINK_TEXTS.straight };
}

/** The probe for both links: the map answers with the roads, and the draft is read then, with what she typed meanwhile. */
export const linkProbeOf = (start: WorkMapPoint, end: WorkMapPoint, current: () => StreetDraft, done: (linked: LinkedStreet | null) => void): RoadProbe => ({
  points: [start, end],
  onRoads: (roads) => done(linkedStreet(current(), roads)),
});

/** The roads under both links: the map's street between them, or a straight line by hand. */
export function streetFromLinkEnds(draft: StreetDraft, start: TapFeatures, end: TapFeatures): { draft: StreetDraft; followed: boolean } {
  const picked = tapStreetDraft(setDrawMode(draft, 'street'), start);
  if (!picked.problem && picked.draft.pick) {
    const marked = tapStreetDraft(tapStreetDraft(picked.draft, start).draft, end);
    const pick = marked.draft.pick;
    if (!marked.problem && pick && pick.name === picked.draft.pick.name && pick.fromM !== null && pick.toM !== null) return { draft: marked.draft, followed: true };
  }
  return { draft: { ...setDrawMode(draft, 'hand'), points: [start.tap, end.tap] }, followed: false };
}

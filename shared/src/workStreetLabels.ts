import type { WorkMapLine } from './workMap.js';
import { labelLineOf } from './lineUnfold.js';

/**
 * The work's street names inside their lines (design ma02, José 01/12: «se ve horrible» next to the
 * prototype). Our label runs along the line in white capitals with the length, «JR. PROGRESO (284 m)»,
 * above our lines; the base map's grey name of those streets is filtered out, so the name over the work
 * line is always ours and always visible (José 28/11). PURE: the web and the APK paint what this returns.
 * MapLibre paint cannot read CSS variables, so the colors are HSL here, one place for both.
 */
/** `percentText`: the selected layer's progress on that street, written after the length. */
export type StreetLabel = { name: string; lengthM: number; percentText?: string };

/** The design's ink (#1F2A37) and white, as HSL. */
export const MAP_INK = 'hsl(215, 28%, 17%)';
export const MAP_WHITE = 'hsl(0, 0%, 100%)';

/** Each street kind: how the label writes it, then every spelling a name may start with. */
const STREET_KINDS: ReadonlyArray<readonly [string, ...string[]]> = [
  ['jr.', 'jr', 'jirón', 'jiron'],
  ['av.', 'av', 'avenida', 'avda.'],
  ['ca.', 'ca', 'calle', 'cl.'],
  ['psje.', 'psje', 'pje.', 'pje', 'pasaje'],
  ['prol.', 'prol', 'prolongación', 'prolongacion'],
];

const tidy = (name: string): string => name.trim().replace(/\s+/g, ' ');

/** The kind of a name and the rest of it: «Jirón Progreso» is jr. + «Progreso». */
function splitKind(name: string): { kind: readonly string[] | null; rest: string } {
  const [first = '', ...others] = tidy(name).split(' ');
  const kind = others.length ? STREET_KINDS.find((spellings) => spellings.includes(first.toLowerCase())) ?? null : null;
  return kind ? { kind, rest: others.join(' ') } : { kind: null, rest: tidy(name) };
}

/** «JR. PROGRESO (284 m)»: the kind shortened, capitals, whole metres without a thousands separator. */
export function streetLabelText(label: StreetLabel): string {
  const { kind, rest } = splitKind(label.name);
  if (!rest) return '';
  const name = (kind ? `${kind[0]} ${rest}` : rest).toUpperCase();
  const measured = Number.isFinite(label.lengthM) && label.lengthM > 0 ? `${name} (${Math.round(label.lengthM)} m)` : name;
  return label.percentText ? `${measured} · ${label.percentText}` : measured;
}

/** Every lowercase spelling of a name, so «Jr. Progreso» also hides the base map's «Jirón Progreso». */
export function streetNameVariants(name: string): string[] {
  const { kind, rest } = splitKind(name);
  if (!rest) return [];
  const lower = rest.toLowerCase();
  return kind ? kind.map((spelling) => `${spelling} ${lower}`) : [lower];
}

/** The names the base map must not write again: those of the labeled lines, once each. */
export const labeledStreetNames = (lines: readonly Pick<WorkMapLine, 'label'>[]): string[] =>
  [...new Set(lines.flatMap((line) => (line.label ? streetNameVariants(line.label.name) : [])))];

const BASEMAP_NAME = ['downcase', ['to-string', ['coalesce', ['get', 'name'], ['get', 'name:latin']]]];

/** The base map's street names except ours; the same shape when there are none, so it switches back. */
export const basemapNameFilter = (names: readonly string[]): unknown[] => ['!', ['in', BASEMAP_NAME, ['literal', [...names]]]];

/** Our label: along the line, white bold capitals, a thin halo in the line's own colour. */
export const STREET_LABEL_MIN_ZOOM = 14;
export const STREET_LABEL_LAYOUT = {
  'symbol-placement': 'line',
  'text-field': ['get', 'label'],
  'text-font': ['Noto Sans Bold'],
  'text-size': ['interpolate', ['linear'], ['zoom'], 14, 9, 18, 12],
  'text-letter-spacing': 0.08,
  'text-max-angle': 30,
  'text-keep-upright': true,
  'text-allow-overlap': false,
  // A short line has one label spot, its middle: where a muted street of the area crosses it there, the
  // street being worked wins (José 01/12: a selected street lost its name to a crossing one). Lower goes first.
  'symbol-sort-key': ['case', ['==', ['get', 'tone'], 'area'], 1, 0],
};
/** Plain white bold with no halo: the line's own colour gives the contrast (José 01/12); a muted line asks for grey. */
export const STREET_LABEL_PAINT = { 'text-color': ['coalesce', ['get', 'labelColor'], MAP_WHITE], 'text-halo-width': 0 };
/** Only lines with a name get a label. */
export const STREET_LABEL_FILTER = ['has', 'label'];

/** The number of a selected street (ma02): a white circle with an ink ring and the number in ink. */
export const STREET_NUMBER_CIRCLE_PAINT = { 'circle-radius': 11, 'circle-color': MAP_WHITE, 'circle-stroke-color': MAP_INK, 'circle-stroke-width': 2.5 } as const;
/**
 * The number always shows (`text-allow-overlap`) and claims its circle in the collision grid (padding
 * around the glyph), so the base map's names are not written over it (José 01/12).
 */
const NUMBER_COLLISION_PAD_PX = 9;
export const STREET_NUMBER_TEXT_LAYOUT = { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': true, 'text-ignore-placement': false, 'text-padding': NUMBER_COLLISION_PAD_PX };
export const STREET_NUMBER_TEXT_PAINT = { 'text-color': MAP_INK } as const;

/** The lines that carry a label, from every group a map draws (its base streets, a batch being marked). */
export const labeledLinesOf = (...groups: ReadonlyArray<readonly WorkMapLine[] | undefined>): WorkMapLine[] =>
  groups.flatMap((group) => (group ?? []).filter((line) => line.label)).map(unfoldedForLabel);

/** The label sits on the line unfolded (a street saved folded, Portal data before 01/12) and without its tiny jogs. */
function unfoldedForLabel(line: WorkMapLine): WorkMapLine {
  const points = line.coordinates.map(([lng, lat]) => ({ lat, lng }));
  const smooth = labelLineOf(points);
  return smooth.length === points.length ? line : { ...line, coordinates: smooth.map((point) => [point.lng, point.lat] as [number, number]) };
}

/** What a map labels (the lines with a name) and the base map names those labels replace. */
export function streetNamesOf(...groups: ReadonlyArray<readonly WorkMapLine[] | undefined>): { lines: WorkMapLine[]; names: string[] } {
  const lines = labeledLinesOf(...groups);
  return { lines, names: labeledStreetNames(lines) };
}

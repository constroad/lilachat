import type { WorkMapLine } from './workMap.js';

/**
 * The work's street names inside their lines (design ma02, José 01/12: «se ve horrible» next to the
 * prototype). Our label runs along the line in white capitals with the length, «JR. PROGRESO (284 m)»,
 * above our lines; the base map's grey name of those streets is filtered out, so the name over the work
 * line is always ours and always visible (José 28/11). PURE: the web and the APK paint what this returns.
 * MapLibre paint cannot read CSS variables, so the colors are HSL here, one place for both.
 */
export type StreetLabel = { name: string; lengthM: number };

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
  return Number.isFinite(label.lengthM) && label.lengthM > 0 ? `${name} (${Math.round(label.lengthM)} m)` : name;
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
};
export const STREET_LABEL_PAINT = { 'text-color': MAP_WHITE, 'text-halo-color': ['get', 'color'], 'text-halo-width': 1 };
/** Only lines with a name get a label. */
export const STREET_LABEL_FILTER = ['has', 'label'];

/** The number of a selected street (ma02): a white circle with an ink ring and the number in ink. */
export const STREET_NUMBER_CIRCLE_PAINT = { 'circle-radius': 11, 'circle-color': MAP_WHITE, 'circle-stroke-color': MAP_INK, 'circle-stroke-width': 2.5 } as const;
export const STREET_NUMBER_TEXT_LAYOUT = { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': true, 'text-ignore-placement': true };
export const STREET_NUMBER_TEXT_PAINT = { 'text-color': MAP_INK } as const;

/** The lines that carry a label, from every group a map draws (its base streets, a batch being marked). */
export const labeledLinesOf = (...groups: ReadonlyArray<readonly WorkMapLine[] | undefined>): WorkMapLine[] =>
  groups.flatMap((group) => (group ?? []).filter((line) => line.label));

/** What a map labels (the lines with a name) and the base map names those labels replace. */
export function streetNamesOf(...groups: ReadonlyArray<readonly WorkMapLine[] | undefined>): { lines: WorkMapLine[]; names: string[] } {
  const lines = labeledLinesOf(...groups);
  return { lines, names: labeledStreetNames(lines) };
}

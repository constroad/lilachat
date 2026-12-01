import { lengthOfLine } from '@constroad/shared/obra';
import type { WorkMapLine } from './workMap.js';
import { labelLineOf } from './lineUnfold.js';
import { metersPerPixel } from './workLineWidth.js';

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

/**
 * What a label can shorten to, longest first, all written by `streetLabelText` so they share one format
 * (José 01/12): «AV. EL SOL (276 m) · 0 %», «AV. EL SOL (276 m)», «AV. EL SOL».
 */
export function streetLabelVariants(label: StreetLabel): string[] {
  const full = streetLabelText(label);
  if (!full) return [];
  const measured = streetLabelText({ name: label.name, lengthM: label.lengthM });
  const name = streetLabelText({ name: label.name, lengthM: 0 });
  return [...new Set([full, measured, name])];
}

/** The zooms the label layer lays out at, from its minimum zoom to the source's last tile zoom. */
export const STREET_LABEL_ZOOMS = [14, 15, 16, 17, 18] as const;
const LABEL_SIZE_FROM: readonly [number, number] = [14, 9];
const LABEL_SIZE_TO: readonly [number, number] = [18, 12];
/** Advance of one bold capital with the layer's letter spacing, in ems (0.57 measured on the APK 01/12, kept with room). */
const LABEL_EM_PER_CHAR = 0.6;
/** Share of the line a label may take: MapLibre drops a label longer than its line, never shortens it. */
const LABEL_FIT_SHARE = 0.92;

/** The label's text size at `zoom`, as the layer interpolates it. */
export function streetLabelSizeAt(zoom: number): number {
  const [fromZoom, fromSize] = LABEL_SIZE_FROM;
  const [toZoom, toSize] = LABEL_SIZE_TO;
  const share = Math.min(1, Math.max(0, (zoom - fromZoom) / (toZoom - fromZoom)));
  return fromSize + share * (toSize - fromSize);
}

/** Screen pixels the text takes along its line in a tile of `zoom`: MapLibre lays it out with the next zoom's size. */
export const labelWidthPx = (text: string, zoom: number): number => text.length * LABEL_EM_PER_CHAR * streetLabelSizeAt(zoom + 1);

/** The text fits along a line of `lineLengthM` in a tile of `zoom`. */
export const labelFitsAt = (text: string, lineLengthM: number, latitude: number, zoom: number): boolean =>
  labelWidthPx(text, zoom) <= (LABEL_FIT_SHARE * lineLengthM) / metersPerPixel(zoom, latitude);

/** `label14`…`label18`: the longest text that fits along the line at each zoom, or '' (no label there). */
export function streetLabelsByZoom(label: StreetLabel, coordinates: ReadonlyArray<readonly [number, number]>): Record<string, string> {
  const variants = streetLabelVariants(label);
  const points = coordinates.map(([lng, lat]) => ({ lat, lng }));
  const lengthM = points.length >= 2 ? lengthOfLine(points) : 0;
  const latitude = points[0]?.lat ?? 0;
  return Object.fromEntries(STREET_LABEL_ZOOMS.map((zoom) => [`label${zoom}`, variants.find((text) => labelFitsAt(text, lengthM, latitude, zoom)) ?? '']));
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

/**
 * Our label: at the middle of the line and along it, white bold capitals. 'line-center', not 'line': 'line'
 * cuts the line at every tile edge and wants the whole label inside one piece, so a street crossing a tile
 * edge lost its name (APK 01/12; gl-js harness: a 261 m street split in the middle had none at zoom 16).
 * The text is the one of the tile's zoom, already shortened to fit (`streetLabelsByZoom`).
 */
export const STREET_LABEL_MIN_ZOOM = STREET_LABEL_ZOOMS[0];
/**
 * The names source keeps a tile's worth of line beyond each tile edge: a line cut short in a tile has its
 * own middle there, and a 373 m street got two labels side by side at zoom 17 (gl-js harness 01/12).
 */
export const STREET_LABEL_SOURCE_BUFFER = 512;
const [FIRST_LABEL_ZOOM, ...NEXT_LABEL_ZOOMS] = STREET_LABEL_ZOOMS;
export const STREET_LABEL_LAYOUT = {
  'symbol-placement': 'line-center',
  'text-field': ['step', ['zoom'], ['get', `label${FIRST_LABEL_ZOOM}`], ...NEXT_LABEL_ZOOMS.flatMap((zoom) => [zoom, ['get', `label${zoom}`]])],
  'text-font': ['Noto Sans Bold'],
  'text-size': ['interpolate', ['linear'], ['zoom'], ...LABEL_SIZE_FROM, ...LABEL_SIZE_TO],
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

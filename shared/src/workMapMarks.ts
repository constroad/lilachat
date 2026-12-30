/**
 * Portal's drawings on a work map (`MapMark`: a giba, a manhole, a bocacalle… José 19/11, El Almirante:
 * Portal showed 33 and Lilachat «Todavía no hay calles»). Read as Portal sends them in the client
 * detail (`workMapMarks`) and turned into what MapLibre draws, on the web and in the app. PURE.
 */
export type MarkPoint = { lat: number; lng: number };
export type WorkMapMarkShape =
  | { kind: 'rect'; corners: [MarkPoint, MarkPoint] }
  | { kind: 'circle'; center: MarkPoint; radiusM: number }
  | { kind: 'arrow'; from: MarkPoint; to: MarkPoint }
  | { kind: 'polygon'; points: MarkPoint[] }
  | { kind: 'symbol'; at: MarkPoint };
export type WorkMapMark = { id: string; type: string; note?: string; shape: WorkMapMarkShape };

/**
 * Portal's `MAP_MARK_TYPES` (`src/constants/mapMarks.ts`): label and categorical color, never the brand. Portal
 * writes them as `hsl(...)`; here the same color in hex, because MapLibre paints plain colors on the web and the phone.
 */
const MARK_TYPES: Record<string, { label: string; color: string }> = {
  giba: { label: 'Giba', color: '#db7706' }, // hsl(32, 95%, 44%)
  bache: { label: 'Bache', color: '#aa8b0e' }, // hsl(48, 85%, 36%)
  buzon: { label: 'Buzón', color: '#205fc5' }, // hsl(217, 72%, 45%)
  sumidero: { label: 'Sumidero', color: '#138496' }, // hsl(188, 78%, 33%)
  poste: { label: 'Poste', color: '#6e3dc2' }, // hsl(262, 52%, 50%)
  arbol: { label: 'Árbol', color: '#1c7d3f' }, // hsl(142, 64%, 30%)
  bocacalle: { label: 'Bocacalle', color: '#ab2b89' }, // hsl(316, 60%, 42%)
  sardinel: { label: 'Sardinel', color: '#724f31' }, // hsl(28, 40%, 32%)
  tapa: { label: 'Tapa', color: '#5b7722' }, // hsl(80, 55%, 30%)
  cono: { label: 'Cono', color: '#dc2618' }, // hsl(4, 80%, 48%)
  otro: { label: 'Otro', color: '#5d636f' }, // hsl(220, 9%, 40%)
};
const typeOf = (type: string) => MARK_TYPES[type] ?? MARK_TYPES.otro!;
/** Every type that has its glyph image on the map. */
export const MARK_ICON_TYPES: readonly string[] = Object.keys(MARK_TYPES);

const circlePath = (cx: number, cy: number, r: number): string => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
/**
 * Portal's `MAP_MARK_ELEMENT_GLYPHS` (`src/constants/mapMarks.ts`): one stroked path per type in a 24 × 24 box, the same
 * on the croquis, the printed plan and here (José 30/12: «veo un chip y letra, no debería ser así»).
 */
const MARK_GLYPHS: Record<string, string> = {
  giba: 'M12 2 L22 12 L12 22 L2 12 Z M6 14.5 H9 C10 10.5 14 10.5 15 14.5 H18',
  bache: 'M6 9 L9.5 6.5 L13 8 L17 6.5 L18.5 10.5 L17 14.5 L13.5 15.5 L10 17.5 L6.5 15 L5 12 Z M17 14.5 L19.5 17 L21 20 M9 11.5 L12 10.5 L14.5 12',
  buzon: `${circlePath(12, 12, 8)} M12 7 V17 M7 12 H17`,
  bocacalle: 'M2 20 H22 M2 13 H5 A3 3 0 0 0 8 10 V3 M22 13 H19 A3 3 0 0 1 16 10 V3',
  sardinel: 'M3 9 H21 V13 H3 Z M6 13 V18 M10 13 V18 M14 13 V18 M18 13 V18',
  poste: `${circlePath(12, 12, 7)} ${circlePath(12, 12, 1.5)}`,
  arbol: `${circlePath(12, 10, 6.5)} M12 16.5 V21`,
  tapa: 'M5 5 H19 V19 H5 Z M5 12 H19 M12 5 V19',
  cono: 'M12 3 L18.5 18 H5.5 Z M8.2 12.5 H15.8 M3.5 21 H20.5',
  sumidero: 'M3 7 H21 V17 H3 Z M7.5 7 V17 M12 7 V17 M16.5 7 V17',
  otro: circlePath(12, 12, 3),
};
const knownType = (type: string) => (MARK_GLYPHS[type] ? type : 'otro');
/** The glyph of a type as an SVG path `d`; an unknown type draws «otro». */
export const markGlyphPath = (type: string): string => MARK_GLYPHS[knownType(type)]!;
/** The name its glyph image has in the map's style. */
export const markIconId = (type: string): string => `mark-${knownType(type)}`;
/** The glyph as an SVG image in its type's color: the web draws it into the map, the APK's PNGs are made from it. */
export const markGlyphSvg = (type: string, sizePx: number): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 24 24" fill="none" stroke="${markColor(type)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${markGlyphPath(type)}"/></svg>`;
/** Portal's `MAP_MARK_TAG_INK`, hsl(220, 13%, 18%): the tags' text on the light map. */
const MARK_TAG_INK = '#282c34';
/** Portal's `MAP_MARK_TAG_MIN_ZOOM`: zoomed out, the elements keep their chip and drop their tag. */
const MARK_TAG_MIN_ZOOM = 16;
const MAX_MARKS = 300;
const MAX_POLYGON_POINTS = 200;
const CIRCLE_STEPS = 32;
const METERS_PER_DEGREE = 111_320;
const MAX_NOTE = 160;

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function pointOf(raw: unknown): MarkPoint | null {
  if (!isFields(raw) || !finite(raw.lat) || !finite(raw.lng)) return null;
  return Math.abs(raw.lat) <= 90 && Math.abs(raw.lng) <= 180 ? { lat: raw.lat, lng: raw.lng } : null;
}

function polygonOf(raw: unknown): WorkMapMarkShape | null {
  if (!Array.isArray(raw)) return null;
  const points = raw.slice(0, MAX_POLYGON_POINTS).map(pointOf);
  return points.length >= 3 && points.every((point): point is MarkPoint => point !== null) ? { kind: 'polygon', points } : null;
}

function rectOf(raw: unknown): WorkMapMarkShape | null {
  if (!Array.isArray(raw)) return null;
  const [a, b] = [pointOf(raw[0]), pointOf(raw[1])];
  return a && b ? { kind: 'rect', corners: [a, b] } : null;
}

function circleOf(raw: Fields): WorkMapMarkShape | null {
  const center = pointOf(raw.center);
  return center && finite(raw.radiusM) && raw.radiusM > 0 ? { kind: 'circle', center, radiusM: raw.radiusM } : null;
}

function arrowOf(raw: Fields): WorkMapMarkShape | null {
  const [from, to] = [pointOf(raw.from), pointOf(raw.to)];
  return from && to ? { kind: 'arrow', from, to } : null;
}

function symbolOf(raw: Fields): WorkMapMarkShape | null {
  const at = pointOf(raw.at);
  return at ? { kind: 'symbol', at } : null;
}

const SHAPE_READERS: Record<WorkMapMarkShape['kind'], (raw: Fields) => WorkMapMarkShape | null> = {
  symbol: symbolOf,
  circle: circleOf,
  arrow: arrowOf,
  rect: (raw) => rectOf(raw.corners),
  polygon: (raw) => polygonOf(raw.points),
};

function shapeOf(raw: unknown): WorkMapMarkShape | null {
  if (!isFields(raw) || typeof raw.kind !== 'string' || !(raw.kind in SHAPE_READERS)) return null;
  return SHAPE_READERS[raw.kind as WorkMapMarkShape['kind']](raw);
}

function markOf(raw: unknown): WorkMapMark | null {
  if (!isFields(raw) || raw.hidden === true || typeof raw.id !== 'string' || typeof raw.type !== 'string') return null;
  const shape = shapeOf(raw.shape);
  if (!shape) return null;
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, MAX_NOTE) : '';
  return { id: raw.id, type: raw.type, ...(note ? { note } : {}), shape };
}

/** Portal's `workMapMarks`, each one checked; a hidden or broken drawing stays out. */
export const workMapMarksOf = (raw: unknown): WorkMapMark[] =>
  (Array.isArray(raw) ? raw.slice(0, MAX_MARKS).map(markOf).filter((mark): mark is WorkMapMark => mark !== null) : []);

export const markLabel = (type: string): string => typeOf(type).label;
/** The type's color on the map, like Portal's croquis; an unknown type takes «Otro»'s. */
export const markColor = (type: string): string => typeOf(type).color;

/** Portal's `MAP_MARK_LIMITS.labelMaxChars`. */
const LABEL_MAX = 32;
const fitLabel = (text: string) => (text.length <= LABEL_MAX ? text : `${text.slice(0, LABEL_MAX - 1).trimEnd()}…`);
/** Like Portal (`elementNameOf`): an «Otro» with a note goes by its note («Parche 1»…), any other by its type. */
export const markName = (mark: Pick<WorkMapMark, 'type' | 'note'>): string => (mark.type === 'otro' && mark.note ? fitLabel(mark.note) : markLabel(mark.type));

const lngLat = (point: MarkPoint): [number, number] => [point.lng, point.lat];
const closed = (ring: Array<[number, number]>) => [...ring, ring[0]!];

function circleRing(center: MarkPoint, radiusM: number): Array<[number, number]> {
  const dLat = radiusM / METERS_PER_DEGREE;
  const dLng = radiusM / (METERS_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180));
  return Array.from({ length: CIRCLE_STEPS }, (_unused, step): [number, number] => {
    const angle = (2 * Math.PI * step) / CIRCLE_STEPS;
    return [center.lng + dLng * Math.cos(angle), center.lat + dLat * Math.sin(angle)];
  });
}

type MarkGeometry = { type: 'Point'; coordinates: [number, number] } | { type: 'LineString'; coordinates: Array<[number, number]> } | { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };

function geometryOf(shape: WorkMapMarkShape): MarkGeometry {
  if (shape.kind === 'symbol') return { type: 'Point', coordinates: lngLat(shape.at) };
  if (shape.kind === 'arrow') return { type: 'LineString', coordinates: [lngLat(shape.from), lngLat(shape.to)] };
  if (shape.kind === 'circle') return { type: 'Polygon', coordinates: [closed(circleRing(shape.center, shape.radiusM))] };
  if (shape.kind === 'polygon') return { type: 'Polygon', coordinates: [closed(shape.points.map(lngLat))] };
  const [a, b] = shape.corners;
  return { type: 'Polygon', coordinates: [closed([lngLat(a), [b.lng, a.lat], lngLat(b), [a.lng, b.lat]])] };
}

/** The drawings as MapLibre reads them: areas as polygons, the arrow as a line, an element as a point. */
export const mapMarkCollection = (marks: readonly WorkMapMark[]) => ({
  type: 'FeatureCollection' as const,
  features: marks.map((mark) => ({ type: 'Feature' as const, id: mark.id, geometry: geometryOf(mark.shape), properties: { id: mark.id, label: markName(mark), note: mark.note ?? '', color: markColor(mark.type), icon: markIconId(mark.type) } })),
});

function pointsOf(shape: WorkMapMarkShape): MarkPoint[] {
  if (shape.kind === 'symbol') return [shape.at];
  if (shape.kind === 'arrow') return [shape.from, shape.to];
  if (shape.kind === 'circle') return [shape.center];
  return shape.kind === 'rect' ? [...shape.corners] : shape.points;
}

/** Where the drawings are, to frame a map without streets. */
export function mapMarksBounds(marks: readonly WorkMapMark[]): [[number, number], [number, number]] | null {
  const points = marks.flatMap((mark) => pointsOf(mark.shape));
  if (!points.length) return null;
  const [lngs, lats] = [points.map((point) => point.lng), points.map((point) => point.lat)];
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

const IS_POINT = ['==', ['geometry-type'], 'Point'];
/**
 * Paint of the drawings, as Portal's croquis (`mapMarkMarkers`, `useMapMarksLayer`): an area filled and outlined in its
 * type's color; an element, a white 27 px chip ringed 2.5 px in its color with the type's glyph inside, in that color
 * (an image per type: `markGlyphSvg`); its tag, dark on white, under the chip from zoom 16.
 */
export const MARK_FILL_PAINT = { 'fill-color': ['get', 'color'], 'fill-opacity': 0.2 };
export const MARK_LINE_PAINT = { 'line-color': ['get', 'color'], 'line-width': 3 };
export const MARK_CHIP_PAINT = { 'circle-radius': 13.5, 'circle-color': '#ffffff', 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 2.5 };
/** The glyph images are 48 px; at 0.36 they draw about 17 px inside the 27 px chip. */
export const MARK_GLYPH_SIZE = 0.36;
export const MARK_GLYPH_LAYOUT = { 'icon-image': ['get', 'icon'], 'icon-size': MARK_GLYPH_SIZE, 'icon-allow-overlap': true, 'icon-ignore-placement': true };
/** The basemap's glyphs only have its own fonts (like the stations' labels). */
export const MARK_TEXT_LAYOUT = {
  'text-field': ['step', ['zoom'], ['case', IS_POINT, '', ['get', 'label']], MARK_TAG_MIN_ZOOM, ['get', 'label']],
  'text-font': ['Noto Sans Bold'],
  'text-size': 10,
  'text-offset': ['case', IS_POINT, ['literal', [0, 2]], ['literal', [0, 0]]],
  'text-anchor': ['case', IS_POINT, 'top', 'center'],
  'text-allow-overlap': false,
};
export const MARK_TEXT_PAINT = { 'text-color': MARK_TAG_INK, 'text-halo-color': '#ffffff', 'text-halo-width': 2 };

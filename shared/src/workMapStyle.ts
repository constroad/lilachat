/**
 * The base map of the work map (José 09/11: «se ve feo, no se parece en nada a tus diseños»).
 *
 * The Stitch design (o-01) draws a quiet plan: white blocks on a light ground, wide pale
 * streets, parks in soft green and the street names in Spanish and in capitals, so the work's
 * colored lines are what stands out. OpenFreeMap's positron was washed-out gray and named the
 * streets in English. Same tiles (free: no token, no card, data from
 * OpenStreetMap), our own style. The road layers keep their OpenMapTiles names: a tap on a
 * street reads them (`ROAD_SOURCE_LAYERS`). MapLibre paint cannot read CSS variables, so the
 * colors are literal HSL here, one place for the web and the APK.
 */
export type MapStyleLayer = {
  id: string;
  type: 'background' | 'fill' | 'line' | 'symbol';
  source?: string;
  'source-layer'?: string;
  minzoom?: number;
  filter?: unknown[];
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
};

export type MapStyle = {
  version: 8;
  name: string;
  /** `url` (a TileJSON) online; `tiles` when the map reads a pack kept on the phone (`offlineMapArea`). */
  sources: Record<string, { type: 'vector'; url?: string; tiles?: string[]; minzoom?: number; maxzoom?: number }>;
  glyphs: string;
  layers: MapStyleLayer[];
};

const TILES = 'openmaptiles';
const FONT_BOLD = ['Noto Sans Bold'];
const FONT_REGULAR = ['Noto Sans Regular'];

/** The colors of the base map: the light plan of o-01 and the dark one of mapa-v2 (audit 20/11). */
export type MapPalette = {
  ground: string; block: string; blockEdge: string; park: string; parkEdge: string; parkText: string; water: string;
  road: string; roadEdge: string; majorRoad: string; majorEdge: string; label: string; placeLabel: string; halo: string;
};

/**
 * José 01/12, «todo lo relacionado a mapas»: every map has ma02's quiet plan. Blocks barely there on the
 * land, avenues the colour of any street (only a bit wider: `AVENUE_BLOCK_PX`), parks kept but muted, so the
 * work's lines and names are the only strong colour. Light: the prototype's land (#EAECE8), white streets
 * and their edge (#CBD0C8).
 */
const LIGHT_ROAD = 'hsl(0, 0%, 100%)';
const LIGHT_ROAD_EDGE = 'hsl(97, 9%, 80%)';
export const LIGHT_MAP_PALETTE: MapPalette = {
  ground: 'hsl(90, 7%, 92%)', block: 'hsl(90, 6%, 90%)', blockEdge: 'hsl(90, 6%, 88%)',
  park: 'hsl(100, 16%, 87%)', parkEdge: 'hsl(100, 14%, 83%)', parkText: 'hsl(100, 12%, 42%)', water: 'hsl(204, 24%, 86%)',
  road: LIGHT_ROAD, roadEdge: LIGHT_ROAD_EDGE, majorRoad: LIGHT_ROAD, majorEdge: LIGHT_ROAD_EDGE,
  label: 'hsl(222, 10%, 58%)', placeLabel: 'hsl(222, 14%, 30%)', halo: 'hsl(0, 0%, 100%)',
};

/**
 * Same tiles, same layers: only the paint turns dark. José 27/11: a navigation app at night (navy land, roads as
 * clearly lighter slate lines); 01/12: quiet like ma02, so blocks a shade off the land, avenues as streets and
 * parks a muted green.
 */
const DARK_ROAD = 'hsl(216, 27%, 33%)';
const DARK_ROAD_EDGE = 'hsl(218, 26%, 21%)';
export const DARK_MAP_PALETTE: MapPalette = {
  ground: 'hsl(218, 24%, 16%)', block: 'hsl(218, 22%, 18%)', blockEdge: 'hsl(218, 20%, 19%)',
  park: 'hsl(150, 16%, 20%)', parkEdge: 'hsl(150, 14%, 22%)', parkText: 'hsl(150, 16%, 52%)', water: 'hsl(214, 36%, 12%)',
  road: DARK_ROAD, roadEdge: DARK_ROAD_EDGE, majorRoad: DARK_ROAD, majorEdge: DARK_ROAD_EDGE,
  label: 'hsl(216, 12%, 62%)', placeLabel: 'hsl(216, 14%, 70%)', halo: 'hsl(220, 30%, 10%)',
};

/** Place names spaced like the street names (APK 01/12: «PACHACÁMAC» read bright and wide over the dark map). */
const PLACE_NAME_SPACING_EM = 0.08;

/** Room kept around a base map street name: it gives way near the work's numbers and labels (José 01/12). */
const STREET_NAME_PADDING_PX = 6;

/** The local name, which in Peru is the Spanish one («Jirón Moquegua»), in capitals. */
const SPANISH_NAME = ['upcase', ['coalesce', ['get', 'name'], ['get', 'name:latin']]];
const MAJOR = ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], true, false];
const STREETS = ['match', ['get', 'class'], ['tertiary', 'minor', 'service', 'track'], true, false];

/** How the base map's road widths grow with the zoom: base of the exponential curve and its [zoom, factor] stops. */
export const ROAD_WIDTH_BASE = 1.6;
export const ROAD_WIDTH_STOPS: ReadonlyArray<readonly [number, number]> = [[12, 0.15], [15, 0.55], [18, 2.4]];
/** Pixels of a block-level street's fill at a factor of 1 (its casing is 2 more). */
const STREET_BLOCK_PX = 9;
/** A road's edge (casing) is this much wider than its fill, at a factor of 1. */
const ROAD_EDGE_PX = 2;
const AVENUE_BLOCK_PX = 13;

/** Width that grows with the zoom: a block-level street is wide, like the design. */
const width = (atBlock: number) => ['interpolate', ['exponential', ROAD_WIDTH_BASE], ['zoom'], ...ROAD_WIDTH_STOPS.flatMap(([zoom, factor]) => [zoom, atBlock * factor])];

/** The factor MapLibre's `exponential` interpolation gives at `zoom`; held at the first and last stop. */
export function roadFactorAt(zoom: number): number {
  const first = ROAD_WIDTH_STOPS[0]!;
  const last = ROAD_WIDTH_STOPS[ROAD_WIDTH_STOPS.length - 1]!;
  if (zoom <= first[0]) return first[1];
  if (zoom >= last[0]) return last[1];
  const upper = ROAD_WIDTH_STOPS.findIndex(([stop]) => stop >= zoom);
  const [fromZoom, fromFactor] = ROAD_WIDTH_STOPS[upper - 1]!;
  const [toZoom, toFactor] = ROAD_WIDTH_STOPS[upper]!;
  const share = (ROAD_WIDTH_BASE ** (zoom - fromZoom) - 1) / (ROAD_WIDTH_BASE ** (toZoom - fromZoom) - 1);
  return fromFactor + share * (toFactor - fromFactor);
}

/** Screen pixels of the base map's drawn street (its fill, without the casing) at `zoom`: the work line covers at least this. */
export const basemapStreetWidthPx = (zoom: number): number => STREET_BLOCK_PX * roadFactorAt(zoom);
/** Screen pixels of the drawn street with its edge: what the eye reads as «the street». */
export const basemapStreetEdgePx = (zoom: number): number => (STREET_BLOCK_PX + ROAD_EDGE_PX) * roadFactorAt(zoom);

const roadLayers = (id: string, filter: unknown[], fill: string, edge: string, atBlock: number): MapStyleLayer[] => [
  { id: `${id}-edge`, type: 'line', source: TILES, 'source-layer': 'transportation', filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': edge, 'line-width': width(atBlock + ROAD_EDGE_PX) } },
  { id, type: 'line', source: TILES, 'source-layer': 'transportation', filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': fill, 'line-width': width(atBlock) } },
];

const groundLayers = (c: MapPalette): MapStyleLayer[] => [
  { id: 'ground', type: 'background', paint: { 'background-color': c.ground } },
  { id: 'water', type: 'fill', source: TILES, 'source-layer': 'water', paint: { 'fill-color': c.water } },
  { id: 'park', type: 'fill', source: TILES, 'source-layer': 'park', paint: { 'fill-color': c.park, 'fill-outline-color': c.parkEdge } },
  { id: 'green', type: 'fill', source: TILES, 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['grass', 'wood'], true, false], paint: { 'fill-color': c.park } },
  { id: 'block', type: 'fill', source: TILES, 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.block, 'fill-outline-color': c.blockEdge } },
];

const labelLayers = (c: MapPalette): MapStyleLayer[] => [
  {
    id: 'street-name',
    type: 'symbol',
    source: TILES,
    'source-layer': 'transportation_name',
    minzoom: 14,
    // Quiet (José 01/12): regular weight, small and pale, so the work's own names and numbers lead.
    // Our symbol layers sit above this one and are placed first: where they are, this name is dropped.
    layout: { 'symbol-placement': 'line', 'text-field': SPANISH_NAME, 'text-font': FONT_REGULAR, 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 9, 18, 11], 'text-letter-spacing': 0.12, 'text-max-angle': 30, 'text-padding': STREET_NAME_PADDING_PX },
    paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.6 },
  },
  {
    id: 'park-name',
    type: 'symbol',
    source: TILES,
    'source-layer': 'park',
    minzoom: 15,
    layout: { 'text-field': SPANISH_NAME, 'text-font': FONT_BOLD, 'text-size': 11, 'text-letter-spacing': 0.1, 'text-max-width': 8 },
    paint: { 'text-color': c.parkText, 'text-halo-color': c.halo, 'text-halo-width': 1.2 },
  },
  {
    id: 'place-name',
    type: 'symbol',
    source: TILES,
    'source-layer': 'place',
    filter: ['match', ['get', 'class'], ['city', 'town', 'suburb', 'neighbourhood', 'quarter'], true, false],
    layout: { 'text-field': SPANISH_NAME, 'text-font': FONT_REGULAR, 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 16, 14], 'text-letter-spacing': PLACE_NAME_SPACING_EM, 'text-max-width': 9 },
    paint: { 'text-color': c.placeLabel, 'text-halo-color': c.halo, 'text-halo-width': 1.6 },
  },
];

/** The base map in the given palette; the layer ids never change, so a theme switch only repaints. */
export function workMapStyle(palette: MapPalette = LIGHT_MAP_PALETTE): MapStyle {
  return {
    version: 8,
    name: 'Obrix · mapa de obra',
    sources: { [TILES]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    layers: [...groundLayers(palette), ...roadLayers('street', STREETS, palette.road, palette.roadEdge, STREET_BLOCK_PX), ...roadLayers('avenue', MAJOR, palette.majorRoad, palette.majorEdge, AVENUE_BLOCK_PX), ...labelLayers(palette)],
  };
}

export const WORK_MAP_STYLE: MapStyle = workMapStyle(LIGHT_MAP_PALETTE);
export const WORK_MAP_DARK_STYLE: MapStyle = workMapStyle(DARK_MAP_PALETTE);

/** Under the map's skeleton until it has drawn (APK and web: a pulse, never a spinner). */
export const MAP_LOADING_TEXT = 'Cargando mapa…';

/** The base map that matches the theme on screen (mapa-v2: dark map in dark mode). */
export const workMapStyleFor = (dark: boolean): MapStyle => (dark ? WORK_MAP_DARK_STYLE : WORK_MAP_STYLE);

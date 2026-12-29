/**
 * The plan model the server makes of a DWG or DXF (José 29/12: «si toco un elemento, ¿no tengo detalle de él?»;
 * `server/src/officePdf/cadPlanScript.ts`). Every coordinate is a plan integer: x to the right, y DOWN, (0, 0) at the
 * fit box's top left, `scale` integers per drawing unit. PURE: read by the web viewer, the APK's WebView page and the
 * server's tests. Whatever does not have the expected shape is dropped, never trusted.
 */
export type PlanBox = [x0: number, y0: number, x1: number, y1: number];
export type PlanLayer = { name: string; color: string; count: number; on: boolean };
export type PlanStroke = { l: number; c: string; d: string[] };
export type PlanFill = PlanStroke & { o: number };
/** `[layer, color, x, y, cap height, angle in degrees (clockwise, y down), text]`, at the left of the baseline. */
export type PlanText = [layer: number, color: string, x: number, y: number, height: number, angle: number, text: string];
export type PlanHitKind = 'line' | 'polyline' | 'arc' | 'circle' | 'ellipse' | 'spline' | 'text' | 'mtext' | 'insert' | 'dimension' | 'hatch' | 'leader' | 'mleader' | 'point' | 'solid' | 'other';
export type PlanDimensionKind = 'linear' | 'aligned' | 'angular' | 'diameter' | 'radius' | 'ordinate';
/** What the detail card shows, in drawing units, as the server measured it from the real geometry. */
export type PlanHitProps = {
  length?: number;
  area?: number;
  radius?: number;
  angle?: number;
  vertices?: number;
  closed?: boolean;
  text?: string;
  height?: number;
  block?: string;
  attribs?: [tag: string, value: string][];
  measurement?: number;
  dimension?: PlanDimensionKind;
  pattern?: string;
  solid?: boolean;
  x?: number;
  y?: number;
};
/** A top-level entity the person can tap: its kind, layer, box and, for a LINE, its segment. */
export type PlanHit = { k: PlanHitKind; l: number; b: PlanBox; p: PlanHitProps; s?: PlanBox; t?: string };
export type PlanModel = {
  v: 1;
  space: 'model' | 'paper';
  /** The drawing units code of the file, as AutoCAD numbers them; 0 is unitless. */
  units: number;
  scale: number;
  origin: [x: number, y: number];
  fit: PlanBox;
  bounds: PlanBox;
  layers: PlanLayer[];
  strokes: PlanStroke[];
  fills: PlanFill[];
  texts: PlanText[];
  hits: PlanHit[];
  /** Snap points, flat: x0, y0, x1, y1 and so on. */
  snaps: number[];
};

const HIT_KINDS = new Set<PlanHitKind>(['line', 'polyline', 'arc', 'circle', 'ellipse', 'spline', 'text', 'mtext', 'insert', 'dimension', 'hatch', 'leader', 'mleader', 'point', 'solid', 'other']);
const DIMENSION_KINDS = new Set<PlanDimensionKind>(['linear', 'aligned', 'angular', 'diameter', 'radius', 'ordinate']);
const NUMBER_PROPS = ['length', 'area', 'radius', 'angle', 'vertices', 'height', 'measurement', 'x', 'y'] as const;
const TEXT_PROPS = ['text', 'block', 'pattern'] as const;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const FALLBACK_COLOR = '#ffffff';

type Loose = Record<string, unknown>;
const isLoose = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isBox = (value: unknown): value is PlanBox => Array.isArray(value) && value.length === 4 && value.every(isFiniteNumber);
const colorOf = (value: unknown): string => (typeof value === 'string' && HEX_COLOR.test(value) ? value.toLowerCase() : FALLBACK_COLOR);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function layerOf(raw: unknown): PlanLayer | null {
  if (!isLoose(raw) || typeof raw.name !== 'string') return null;
  return { name: raw.name, color: colorOf(raw.color), count: isFiniteNumber(raw.count) ? raw.count : 0, on: raw.on !== false };
}

function attribsOf(raw: unknown): [string, string][] {
  return listOf(raw).filter((pair): pair is [string, string] => Array.isArray(pair) && pair.length === 2 && pair.every((part) => typeof part === 'string'));
}

function propsOf(raw: unknown): PlanHitProps {
  if (!isLoose(raw)) return {};
  const props: PlanHitProps = {};
  for (const key of NUMBER_PROPS) if (isFiniteNumber(raw[key])) props[key] = raw[key];
  for (const key of TEXT_PROPS) if (typeof raw[key] === 'string') props[key] = raw[key];
  if (typeof raw.closed === 'boolean') props.closed = raw.closed;
  if (typeof raw.solid === 'boolean') props.solid = raw.solid;
  if (raw.attribs !== undefined) props.attribs = attribsOf(raw.attribs);
  if (DIMENSION_KINDS.has(raw.dimension as PlanDimensionKind)) props.dimension = raw.dimension as PlanDimensionKind;
  return props;
}

function hitOf(raw: unknown, layers: number): PlanHit | null {
  if (!isLoose(raw) || !HIT_KINDS.has(raw.k as PlanHitKind) || !isFiniteNumber(raw.l) || raw.l < 0 || raw.l >= layers || !isBox(raw.b)) return null;
  const hit: PlanHit = { k: raw.k as PlanHitKind, l: raw.l, b: raw.b, p: propsOf(raw.p) };
  if (isBox(raw.s)) hit.s = raw.s;
  if (typeof raw.t === 'string') hit.t = raw.t;
  return hit;
}

function strokeOf(raw: unknown, layers: number): PlanStroke | null {
  if (!isLoose(raw) || !isFiniteNumber(raw.l) || raw.l < 0 || raw.l >= layers) return null;
  const chunks = listOf(raw.d).filter((chunk): chunk is string => typeof chunk === 'string' && chunk.length > 0);
  return chunks.length ? { l: raw.l, c: colorOf(raw.c), d: chunks } : null;
}

function fillOf(raw: unknown, layers: number): PlanFill | null {
  const stroke = strokeOf(raw, layers);
  if (!stroke || !isLoose(raw)) return null;
  return { ...stroke, o: isFiniteNumber(raw.o) ? Math.min(1, Math.max(0, raw.o)) : 1 };
}

function textOf(raw: unknown, layers: number): PlanText | null {
  if (!Array.isArray(raw) || raw.length !== 7) return null;
  const [layer, color, x, y, height, angle, text] = raw as unknown[];
  if (!isFiniteNumber(layer) || layer < 0 || layer >= layers || ![x, y, height, angle].every(isFiniteNumber) || typeof text !== 'string') return null;
  return [layer, colorOf(color), x as number, y as number, height as number, angle as number, text];
}

const kept = <T>(raw: unknown, read: (item: unknown, layers: number) => T | null, layers: number): T[] =>
  listOf(raw).map((item) => read(item, layers)).filter((item): item is T => item !== null);

/** The model checked and cleaned; `null` when it is not a plan model of this version. */
export function planModelOf(raw: unknown): PlanModel | null {
  if (!isLoose(raw) || raw.v !== 1 || !isFiniteNumber(raw.scale) || raw.scale <= 0 || !isBox(raw.fit)) return null;
  const layers = listOf(raw.layers).map(layerOf).filter((layer): layer is PlanLayer => layer !== null);
  if (layers.length !== listOf(raw.layers).length) return null;
  const origin = listOf(raw.origin);
  const snaps = listOf(raw.snaps).filter(isFiniteNumber);
  return {
    v: 1,
    space: raw.space === 'paper' ? 'paper' : 'model',
    units: isFiniteNumber(raw.units) ? raw.units : 0,
    scale: raw.scale,
    origin: [isFiniteNumber(origin[0]) ? origin[0] : 0, isFiniteNumber(origin[1]) ? origin[1] : 0],
    fit: raw.fit,
    bounds: isBox(raw.bounds) ? raw.bounds : raw.fit,
    layers,
    strokes: kept(raw.strokes, strokeOf, layers.length),
    fills: kept(raw.fills, fillOf, layers.length),
    texts: kept(raw.texts, textOf, layers.length),
    hits: kept(raw.hits, hitOf, layers.length),
    snaps: snaps.length % 2 ? snaps.slice(0, -1) : snaps,
  };
}

/** Nothing to draw: the viewer's empty state. */
export const isEmptyPlan = (model: PlanModel): boolean => !model.strokes.length && !model.fills.length && !model.texts.length;

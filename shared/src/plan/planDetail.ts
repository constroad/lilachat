import type { PlanDimensionKind, PlanHit, PlanModel } from './planModel.js';
import { formatPlanAngle, formatPlanArea, formatPlanLength, formatPlanNumber } from './planUnits.js';

/**
 * The card of a tapped element (José 29/12: «si toco un elemento, ¿no tengo detalle de él?»): its name, its layer
 * and rows of what it measures, only what the file says. PURE.
 */
export type PlanDetailRow = [label: string, value: string];
export type PlanDetail = { title: string; subtitle: string; rows: PlanDetailRow[] };

const TITLES: Record<PlanHit['k'], string> = {
  line: 'Línea',
  polyline: 'Polilínea',
  arc: 'Arco',
  circle: 'Círculo',
  ellipse: 'Elipse',
  spline: 'Curva',
  text: 'Texto',
  mtext: 'Texto',
  insert: 'Bloque',
  dimension: 'Cota',
  hatch: 'Sombreado',
  leader: 'Directriz',
  mleader: 'Directriz',
  point: 'Punto',
  solid: 'Relleno',
  other: 'Elemento',
};
const DIMENSION_TITLES: Record<PlanDimensionKind, string> = {
  linear: 'Cota lineal',
  aligned: 'Cota alineada',
  angular: 'Cota angular',
  diameter: 'Cota de diámetro',
  radius: 'Cota de radio',
  ordinate: 'Cota de coordenada',
};

function titleOf(hit: PlanHit): string {
  const { p } = hit;
  if (hit.k === 'polyline' && p.closed) return 'Polilínea cerrada';
  if (hit.k === 'insert' && p.block) return `Bloque «${p.block}»`;
  if (hit.k === 'dimension' && p.dimension) return DIMENSION_TITLES[p.dimension];
  if (hit.k === 'hatch') return p.solid ? 'Relleno sólido' : p.pattern ? `Sombreado ${p.pattern}` : TITLES.hatch;
  if (hit.k === 'other' && hit.t) return `Elemento ${hit.t}`;
  return TITLES[hit.k];
}

type Row = PlanDetailRow | null;
const length = (label: string, value: number | undefined, units: number): Row => (value === undefined ? null : [label, formatPlanLength(value, units)]);
const area = (value: number | undefined, units: number): Row => (value === undefined ? null : ['Área', formatPlanArea(value, units)]);
const textRow = (value: string | undefined): Row => [value?.includes('\n') ? 'Contenido' : 'Texto', value?.trim() ? value.trim() : 'Sin texto'];

function measureRow(hit: PlanHit, units: number): Row {
  const { measurement } = hit.p;
  if (measurement === undefined) return null;
  return ['Medida', hit.p.dimension === 'angular' ? formatPlanAngle(measurement) : formatPlanLength(measurement, units)];
}

function insertRows(hit: PlanHit): Row[] {
  const attribs = hit.p.attribs ?? [];
  return attribs.length ? attribs.map(([tag, value]): PlanDetailRow => [tag, value]) : [['Atributos', 'Sin atributos']];
}

type RowsOf = (hit: PlanHit, units: number) => Row[];
const lengthOnly: RowsOf = (hit, units) => [length('Largo', hit.p.length, units)];
const textOnly: RowsOf = (hit) => [textRow(hit.p.text)];
const optional = (label: string, value: string | undefined): Row => (value === undefined ? null : [label, value]);

function polylineRows(hit: PlanHit, units: number): Row[] {
  const { p } = hit;
  return [length(p.closed ? 'Perímetro' : 'Largo', p.length, units), p.closed ? area(p.area, units) : null, optional('Vértices', p.vertices?.toString())];
}

function arcRows(hit: PlanHit, units: number): Row[] {
  const { p } = hit;
  return [length('Radio', p.radius, units), length('Largo del arco', p.length, units), optional('Ángulo', p.angle === undefined ? undefined : formatPlanAngle(p.angle))];
}

function circleRows(hit: PlanHit, units: number): Row[] {
  const { p } = hit;
  const diameter = p.radius === undefined ? undefined : p.radius * 2;
  return [length('Radio', p.radius, units), length('Diámetro', diameter, units), length('Perímetro', p.length, units), area(p.area, units)];
}

const pointRows: RowsOf = (hit) => [optional('X', hit.p.x === undefined ? undefined : formatPlanNumber(hit.p.x, 3)), optional('Y', hit.p.y === undefined ? undefined : formatPlanNumber(hit.p.y, 3))];

const ROWS: Record<PlanHit['k'], RowsOf> = {
  line: lengthOnly,
  ellipse: lengthOnly,
  spline: lengthOnly,
  polyline: polylineRows,
  arc: arcRows,
  circle: circleRows,
  text: (hit, units) => [textRow(hit.p.text), length('Altura', hit.p.height, units)],
  mtext: (hit, units) => [textRow(hit.p.text), length('Altura', hit.p.height, units)],
  insert: (hit) => insertRows(hit),
  dimension: (hit, units) => [measureRow(hit, units), optional('Texto', hit.p.text || undefined)],
  hatch: (hit, units) => [area(hit.p.area, units), hit.p.solid ? null : ['Patrón', hit.p.pattern || 'Sin nombre']],
  leader: textOnly,
  mleader: textOnly,
  point: pointRows,
  solid: () => [],
  other: () => [],
};

/** What the card says about `hit`, in the model's units. */
export function planDetailOf(hit: PlanHit, model: Pick<PlanModel, 'layers' | 'units'>): PlanDetail {
  const layer = model.layers[hit.l]?.name ?? '0';
  return { title: titleOf(hit), subtitle: `Capa ${layer}`, rows: ROWS[hit.k](hit, model.units).filter((row): row is PlanDetailRow => row !== null) };
}

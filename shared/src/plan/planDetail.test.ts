import { describe, expect, it } from 'vitest';
import { planDetailOf } from './planDetail.js';
import type { PlanHit } from './planModel.js';
import { formatPlanAngle, formatPlanArea, formatPlanLength, formatPlanNumber } from './planUnits.js';

/** José 29/12: «si toco un elemento, ¿no tengo detalle de él?». What the card says of each kind, in the file's units. */
const METERS = 6;
const MILLIMETERS = 4;
const model = (units = METERS) => ({ layers: [{ name: 'MUROS', color: '#ffffff', count: 1, on: true }], units });
const hit = (k: PlanHit['k'], p: PlanHit['p'], extra: Partial<PlanHit> = {}): PlanHit => ({ k, l: 0, b: [0, 0, 10, 10], p, ...extra });

describe('planDetailOf', () => {
  it('a line says its length; its layer goes under the name', () => {
    // Act
    const detail = planDetailOf(hit('line', { length: 4 }), model());
    // Assert
    expect(detail).toEqual({ title: 'Línea', subtitle: 'Capa MUROS', rows: [['Largo', '4.00 m']] });
  });

  it('a closed polyline says its perimeter, area and vertices; an open one only its length', () => {
    // Act
    const closed = planDetailOf(hit('polyline', { length: 42, area: 108, vertices: 4, closed: true }), model());
    const open = planDetailOf(hit('polyline', { length: 3.141593, vertices: 2, closed: false }), model());
    // Assert
    expect(closed.title).toBe('Polilínea cerrada');
    expect(closed.rows).toEqual([['Perímetro', '42.00 m'], ['Área', '108.00 m²'], ['Vértices', '4']]);
    expect(open.rows).toEqual([['Largo', '3.14 m'], ['Vértices', '2']]);
  });

  it('an arc says radius, length and angle; a circle radius, diameter, perimeter and area', () => {
    // Act
    const arc = planDetailOf(hit('arc', { radius: 1.5, length: 2.356194, angle: 90 }), model());
    const circle = planDetailOf(hit('circle', { radius: 0.5, area: 0.7853982, length: 3.141593 }), model());
    // Assert
    expect(arc.rows).toEqual([['Radio', '1.50 m'], ['Largo del arco', '2.36 m'], ['Ángulo', '90°']]);
    expect(circle.rows).toEqual([['Radio', '0.500 m'], ['Diámetro', '1.00 m'], ['Perímetro', '3.14 m'], ['Área', '0.785 m²']]);
  });

  it('a text says what it says; several lines are its content', () => {
    // Act
    const text = planDetailOf(hit('text', { text: 'SALA COMEDOR', height: 0.3 }), model());
    const mtext = planDetailOf(hit('mtext', { text: 'Dormitorio 1\nPiso de madera' }), model());
    const blank = planDetailOf(hit('leader', { text: '  ' }), model());
    // Assert
    expect(text.rows).toEqual([['Texto', 'SALA COMEDOR'], ['Altura', '0.300 m']]);
    expect(mtext.rows).toEqual([['Contenido', 'Dormitorio 1\nPiso de madera']]);
    expect(blank).toEqual(expect.objectContaining({ title: 'Directriz', rows: [['Texto', 'Sin texto']] }));
  });

  it('a block is named after itself and shows its attributes', () => {
    // Act
    const table = planDetailOf(hit('insert', { block: 'MESA', attribs: [['CODIGO', 'M-01'], ['MATERIAL', 'Roble']] }), model());
    const plain = planDetailOf(hit('insert', { block: 'POSTE', attribs: [] }), model());
    // Assert
    expect(table).toEqual({ title: 'Bloque «MESA»', subtitle: 'Capa MUROS', rows: [['CODIGO', 'M-01'], ['MATERIAL', 'Roble']] });
    expect(plain.rows).toEqual([['Atributos', 'Sin atributos']]);
  });

  it('a dimension says its measurement (an angle in degrees) and its override text', () => {
    // Act
    const linear = planDetailOf(hit('dimension', { measurement: 12, dimension: 'linear' }), model());
    const angular = planDetailOf(hit('dimension', { measurement: 45.25, dimension: 'angular' }), model());
    const overridden = planDetailOf(hit('dimension', { measurement: 3, dimension: 'aligned', text: 'VAR.' }), model());
    // Assert
    expect(linear).toEqual(expect.objectContaining({ title: 'Cota lineal', rows: [['Medida', '12.00 m']] }));
    expect(angular.rows).toEqual([['Medida', '45.3°']]);
    expect(overridden.rows).toEqual([['Medida', '3.00 m'], ['Texto', 'VAR.']]);
  });

  it('a hatch says its area and pattern; a solid fill only its area', () => {
    // Act
    const pattern = planDetailOf(hit('hatch', { area: 6, pattern: 'ANSI31', solid: false }), model());
    const solid = planDetailOf(hit('hatch', { area: 1, pattern: 'SOLID', solid: true }), model());
    // Assert
    expect(pattern).toEqual(expect.objectContaining({ title: 'Sombreado ANSI31', rows: [['Área', '6.00 m²'], ['Patrón', 'ANSI31']] }));
    expect(solid).toEqual(expect.objectContaining({ title: 'Relleno sólido', rows: [['Área', '1.00 m²']] }));
  });

  it('a point says its coordinates; an unknown entity names its DXF type and invents nothing', () => {
    // Act
    const point = planDetailOf(hit('point', { x: 266012.5, y: 5 }), model());
    const other = planDetailOf(hit('other', {}, { t: '3DSOLID' }), model());
    const missingLayer = planDetailOf({ ...hit('solid', {}), l: 7 }, model());
    // Assert
    expect(point.rows).toEqual([['X', '266\u2009012.500'], ['Y', '5.000']]);
    expect(other).toEqual({ title: 'Elemento 3DSOLID', subtitle: 'Capa MUROS', rows: [] });
    expect(missingLayer.subtitle).toBe('Capa 0');
  });

  it('a file in millimeters reads in meters; one without units reads the plain number', () => {
    // Act
    const inMillimeters = planDetailOf(hit('line', { length: 4000 }), model(MILLIMETERS));
    const unitless = planDetailOf(hit('polyline', { length: 40, area: 100, closed: true }), model(0));
    // Assert
    expect(inMillimeters.rows).toEqual([['Largo', '4.00 m']]);
    expect(unitless.rows).toEqual([['Perímetro', '40.00'], ['Área', '100.00']]);
  });
});

describe('plan units', () => {
  it('meters from millimeters, centimeters and meters; feet and inches as they are', () => {
    // Act / Assert
    expect(formatPlanLength(2350, 4)).toBe('2.35 m');
    expect(formatPlanLength(235, 5)).toBe('2.35 m');
    expect(formatPlanLength(12, 2)).toBe('12.00 ft');
    expect(formatPlanLength(3.5, 1)).toBe('3.50 in');
    expect(formatPlanArea(1_000_000, 4)).toBe('1.00 m²');
    expect(formatPlanArea(144, 2)).toBe('144.00 ft²');
  });

  it('thin spaces between thousands from 10 000, a true minus, small values with three decimals', () => {
    // Act / Assert
    expect(formatPlanNumber(8_720_101.2)).toBe('8\u2009720\u2009101.20');
    expect(formatPlanNumber(9999.5)).toBe('9999.50');
    expect(formatPlanNumber(-3.5)).toBe('−3.50');
    expect(formatPlanNumber(-0.001)).toBe('0.00');
    expect(formatPlanLength(0.15, 6)).toBe('0.150 m');
    expect(formatPlanLength(0, 6)).toBe('0.00 m');
    expect(formatPlanLength(7, 99)).toBe('7.00');
  });

  it('angles in whole degrees when they are whole', () => {
    // Act / Assert
    expect(formatPlanAngle(90)).toBe('90°');
    expect(formatPlanAngle(22.54)).toBe('22.5°');
  });
});

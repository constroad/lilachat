import { describe, expect, it } from 'vitest';
import type { WorkMap, WorkMapView } from './workMap.js';
import { layerRowsOf, NO_HIDDEN_LAYERS, toggleLayer, isLayerOn } from './workMapLayers.js';
import { LAYER_PILL_DOTS_MAX, layerPillDotsOf, markPluralLabel, markTypeRowLabel, workMetradoOf } from './workMapLayerCard.js';
import type { WorkMapMark } from './workMapMarks.js';

const line = [{ lat: -12, lng: -77 }, { lat: -11.999, lng: -77 }];
const MAP: WorkMap = {
  streets: [{ id: 's1', name: 'Jr. Lima', line, lengthM: 100, widthM: 6 }, { id: 's2', name: 'Jr. Cusco', line, lengthM: 200 }],
  scopes: [
    { id: 'c1', streetId: 's1', fromM: 0, toM: 100, workIds: ['w1', 'w2'], stageId: 'e1' },
    { id: 'c2', streetId: 's2', fromM: 0, toM: 200, workIds: ['w2'], stageId: 'e2' },
  ],
  progress: [],
  works: [
    { id: 'w1', name: 'Imprimación', color: '#3b82f6' },
    { id: 'w2', name: 'Carpeta', color: '#111827' },
    { id: 'w3', name: 'Base', color: '#a16207' },
    { id: 'w4', name: 'Sello', color: '#16a34a' },
  ],
  stages: [{ id: 'e1', name: 'Etapa 1' }, { id: 'e2', name: 'Etapa 2' }],
};

describe('workMetradoOf', () => {
  it('in m² when every stretch of the work has a width', () => {
    expect(workMetradoOf(MAP, 'w1')).toBe('600 m²');
  });
  it('in metres when a stretch has none', () => {
    expect(workMetradoOf(MAP, 'w2')).toBe('300 m');
  });
  it('follows the stage of the filter', () => {
    expect(workMetradoOf(MAP, 'w2', { stageId: 'e1' })).toBe('600 m²');
  });
  it('is empty for a work no street carries', () => {
    expect(workMetradoOf(MAP, 'w3')).toBe('');
  });
});

describe('layerPillDotsOf', () => {
  it('the colours of the works switched on, at most three', () => {
    // Arrange
    const layers = toggleLayer(NO_HIDDEN_LAYERS, 'works', 'w1');
    // Act
    const dots = layerPillDotsOf(MAP.works, layers);
    // Assert
    expect(dots).toEqual(['#111827', '#a16207', '#16a34a']);
    expect(layerPillDotsOf(MAP.works, NO_HIDDEN_LAYERS)).toHaveLength(LAYER_PILL_DOTS_MAX);
  });
  it('no dots when every work is off or there are none', () => {
    const off = MAP.works.reduce((layers, work) => toggleLayer(layers, 'works', work.id), NO_HIDDEN_LAYERS);
    expect(layerPillDotsOf(MAP.works, off)).toEqual([]);
    expect(layerPillDotsOf([], NO_HIDDEN_LAYERS)).toEqual([]);
  });
});

describe('mark type rows', () => {
  it('plural with more than one, as Portal: «Gibas 6», «Buzones 2», «Árboles 3»', () => {
    expect(markTypeRowLabel('giba', 6)).toBe('Gibas 6');
    expect(markTypeRowLabel('buzon', 2)).toBe('Buzones 2');
    expect(markTypeRowLabel('arbol', 3)).toBe('Árboles 3');
    expect(markTypeRowLabel('sardinel', 2)).toBe('Sardineles 2');
  });
  it('singular with one, and an unknown type as «Otros»', () => {
    expect(markPluralLabel('giba', 1)).toBe('Giba');
    expect(markPluralLabel('nuevo', 4)).toBe('Otros');
  });
  it('the panel rows carry the title and the metrado', () => {
    // Arrange
    const point = { kind: 'symbol', at: { lat: -12, lng: -77 } } as const;
    const marks: WorkMapMark[] = [{ id: 'm1', type: 'giba', shape: point }, { id: 'm2', type: 'giba', shape: point }];
    const view = { works: [{ id: 'w1', name: 'Imprimación', color: '#3b82f6', percent: 0 }] } as unknown as WorkMapView;
    // Act
    const rows = layerRowsOf(view, marks, [], MAP);
    // Assert
    expect(rows.marks[0]?.title).toBe('Gibas 2');
    expect(rows.works[0]?.metrado).toBe('600 m²');
  });
});

describe('field layers', () => {
  it('«Programado» and «Descargas» start on and switch off', () => {
    expect(isLayerOn(NO_HIDDEN_LAYERS, 'field', 'planned')).toBe(true);
    expect(isLayerOn(toggleLayer(NO_HIDDEN_LAYERS, 'field', 'units'), 'field', 'units')).toBe(false);
  });
});

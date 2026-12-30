import { describe, expect, it } from 'vitest';
import { workMapStageFilter, workMapTramoFilter, workMapView, workMapWorkFilter, type WorkMap } from './workMap.js';
import { layerPercentOf } from './workLayerPercent.js';
import { ALL_STAGES, ALL_TRAMOS, focusStageOf, observationsOfShown, pinsNearStreets, shownStreetsOf, stageChipsOf, stageEmptyNoteOf, tramoChoicesOf, tramosOf } from './workMapStages.js';
import type { WorkMapObservation } from './workMapObservations.js';

/** About 111 m of latitude per 0.001°: each street runs north, 0.01° of longitude apart. */
const street = (id: string, name: string, lng: number) => ({ id, name, line: [{ lat: -12, lng }, { lat: -11.999, lng }], lengthM: 111 });
const MAP: WorkMap = {
  streets: [street('s1', 'Tramo 1', -77), street('s2', 'Tramo 2', -76.99), street('s3', 'Jr. Lima', -76.98)],
  scopes: [
    { id: 'c1', streetId: 's1', fromM: 0, toM: 50, workIds: ['w1'], stageId: 'e1' },
    { id: 'c2', streetId: 's1', fromM: 60, toM: 111, workIds: ['w1'], stageId: 'e1' },
    { id: 'c3', streetId: 's2', fromM: 0, toM: 111, workIds: ['w1'], stageId: 'e1' },
    { id: 'c4', streetId: 's3', fromM: 0, toM: 100, workIds: ['w1', 'w2'], stageId: 'e2' },
  ],
  progress: [
    { streetId: 's1', workId: 'w1', fromM: 0, toM: 50, date: '2026-12-01', rework: false },
    { streetId: 's3', workId: 'w1', fromM: 0, toM: 100, date: '2026-12-02', rework: false },
  ],
  works: [{ id: 'w1', name: 'Imprimación', color: '#3b82f6' }, { id: 'w2', name: 'Carpeta', color: '#111827' }],
  stages: [{ id: 'e1', name: 'Etapa 1' }, { id: 'e2', name: 'Etapa 2' }, { id: 'e3', name: 'Etapa 3' }],
};

describe('tramosOf', () => {
  it('makes one tramo per street of the stage: from the first metre, to the last, the sum as its length', () => {
    // Act
    const tramos = tramosOf(MAP, 'e1');
    // Assert
    expect(tramos).toEqual([
      { id: 's1', name: 'Tramo 1', fromM: 0, toM: 111, lengthM: 101 },
      { id: 's2', name: 'Tramo 2', fromM: 0, toM: 111, lengthM: 111 },
    ]);
  });
  it('without a stage, every street with stretches, in the streets order', () => {
    expect(tramosOf(MAP).map((tramo) => tramo.id)).toEqual(['s1', 's2', 's3']);
  });
  it('a stage with no stretches has no tramos', () => {
    expect(tramosOf(MAP, 'e3')).toEqual([]);
  });
  it('an unnamed street takes a readable name', () => {
    const map = { ...MAP, streets: [{ ...street('s1', '', -77) }] };
    expect(tramosOf(map, 'e1')[0]?.name).toBe('Calle sin nombre');
  });
});

describe('stageChipsOf', () => {
  it('«Todas» first, then each stage, the picked one selected', () => {
    // Act
    const chips = stageChipsOf(MAP, { stageId: 'e2' });
    // Assert
    expect(chips.map((chip) => `${chip.label}${chip.selected ? '*' : ''}`)).toEqual([`${ALL_STAGES}`, 'Etapa 1', 'Etapa 2*', 'Etapa 3']);
  });
  it('«Todas» is selected with no stage', () => {
    expect(stageChipsOf(MAP, {})[0]).toEqual({ id: '', label: ALL_STAGES, selected: true });
  });
  it('shows nothing with fewer than two stages', () => {
    expect(stageChipsOf({ ...MAP, stages: [{ id: 'e1', name: 'Etapa 1' }] }, {})).toEqual([]);
    expect(stageChipsOf({ ...MAP, stages: [] }, {})).toEqual([]);
  });
});

describe('focusStageOf', () => {
  it('is the picked stage, or the only one, never a guess among several', () => {
    expect(focusStageOf(MAP, { stageId: 'e2' })).toBe('e2');
    expect(focusStageOf(MAP, {})).toBeUndefined();
    expect(focusStageOf({ ...MAP, stages: [{ id: 'e1', name: 'Etapa 1' }] }, {})).toBe('e1');
  });
});

describe('tramoChoicesOf', () => {
  it('«Todos los tramos» first, then the stage tramos, only with two or more', () => {
    // Act
    const choices = tramoChoicesOf(MAP, { stageId: 'e1', tramoId: 's2' });
    // Assert
    expect(choices.map((choice) => `${choice.label}${choice.selected ? '*' : ''}`)).toEqual([ALL_TRAMOS, 'Tramo 1', 'Tramo 2*']);
  });
  it('no select for a stage with one tramo, for «Todas» among several stages, or with no stages', () => {
    expect(tramoChoicesOf(MAP, { stageId: 'e2' })).toEqual([]);
    expect(tramoChoicesOf(MAP, {})).toEqual([]);
    expect(tramoChoicesOf({ ...MAP, stages: [] }, {})).toEqual([]);
  });
  it('a lone stage offers its tramos with no chip picked', () => {
    const map = { ...MAP, stages: [{ id: 'e1', name: 'Etapa 1' }] };
    expect(tramoChoicesOf(map, {}).map((choice) => choice.id)).toEqual(['', 's1', 's2']);
  });
});

describe('stageEmptyNoteOf', () => {
  it('says a picked stage has nothing on the map yet', () => {
    expect(stageEmptyNoteOf(MAP, { stageId: 'e3' })).toBe('Etapa 3 aún sin tramos en el mapa');
  });
  it('says nothing for a stage with tramos or with no stage picked', () => {
    expect(stageEmptyNoteOf(MAP, { stageId: 'e1' })).toBeNull();
    expect(stageEmptyNoteOf(MAP, {})).toBeNull();
  });
});

describe('the tramo filter', () => {
  it('cuts the view to the tramo street: figures, streets and lines', () => {
    // Act
    const view = workMapView(MAP, { stageId: 'e1', tramoId: 's1' });
    // Assert
    expect(view.streets.map((one) => one.id)).toEqual(['s1']);
    expect(view.totalM).toBe(101);
    expect(view.doneM).toBe(50);
    expect(view.done.every((line) => line.streetId === 's1')).toBe(true);
  });
  it('a new stage drops the tramo; the work and the day keep it', () => {
    const filter = workMapTramoFilter({ stageId: 'e1', untilDay: '2026-12-01' }, 's1');
    expect(filter).toEqual({ stageId: 'e1', tramoId: 's1', untilDay: '2026-12-01' });
    expect(workMapStageFilter(MAP, filter, 'e2')).toEqual({ stageId: 'e2', untilDay: '2026-12-01' });
    expect(workMapWorkFilter(filter, 'w1')).toEqual({ stageId: 'e1', workId: 'w1', tramoId: 's1', untilDay: '2026-12-01' });
    expect(workMapTramoFilter(filter, '')).toEqual({ stageId: 'e1', untilDay: '2026-12-01' });
  });
  it('the layer percent follows the tramo too', () => {
    expect(layerPercentOf(MAP, 'w1', { stageId: 'e1' })).toBe(24);
    expect(layerPercentOf(MAP, 'w1', { stageId: 'e1', tramoId: 's1' })).toBe(50);
    expect(layerPercentOf(MAP, 'w1', { stageId: 'e1', tramoId: 's2' })).toBe(0);
  });
});

describe('what the stage and tramo leave on the map', () => {
  const observation = (id: string, streetId?: string): WorkMapObservation => ({ id, text: 'Bache', status: 'open', photos: [], ...(streetId ? { streetId } : {}), point: { lat: -12, lng: -77 } });

  it('the shown streets are those of the stage, then the tramo; none narrowed with no stage', () => {
    expect(shownStreetsOf(MAP, {})).toBeNull();
    expect(shownStreetsOf(MAP, { workId: 'w2' })).toBeNull();
    expect(shownStreetsOf(MAP, { stageId: 'e1' })?.map((one) => one.id)).toEqual(['s1', 's2']);
    expect(shownStreetsOf(MAP, { stageId: 'e1', tramoId: 's2' })?.map((one) => one.id)).toEqual(['s2']);
  });
  it('an observation on another street leaves; one with no street stays', () => {
    // Arrange
    const observations = [observation('o1', 's1'), observation('o2', 's3'), observation('o3')];
    // Act
    const shown = observationsOfShown(observations, shownStreetsOf(MAP, { stageId: 'e1' }));
    // Assert
    expect(shown.map((one) => one.id)).toEqual(['o1', 'o3']);
    expect(observationsOfShown(observations, null)).toBe(observations);
  });
  it('a pin stays only near a shown street', () => {
    // Arrange: 0.0003° east of s1 is ~33 m; s3 is ~2 km away.
    const pins = [{ id: 'near', lat: -11.9995, lng: -76.9997 }, { id: 'far', lat: -11.9995, lng: -76.98 }];
    // Act
    const shown = pinsNearStreets(pins, shownStreetsOf(MAP, { stageId: 'e1', tramoId: 's1' }));
    // Assert
    expect(shown.map((pin) => pin.id)).toEqual(['near']);
    expect(pinsNearStreets(pins, null)).toBe(pins);
  });
});

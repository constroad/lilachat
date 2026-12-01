import { describe, expect, it } from 'vitest';
import {
  basemapNameFilter, STREET_LABEL_LAYOUT, STREET_LABEL_PAINT, STREET_NUMBER_CIRCLE_PAINT, STREET_NUMBER_TEXT_LAYOUT, STREET_NUMBER_TEXT_PAINT,
  labeledLinesOf, labeledStreetNames, streetLabelText, streetNamesOf, streetNameVariants, MAP_INK, MAP_WHITE,
  STREET_LABEL_SOURCE_BUFFER, STREET_LABEL_ZOOMS, labelFitsAt, streetLabelSizeAt, streetLabelVariants, streetLabelsByZoom,
} from './workStreetLabels.js';
import { workMapCollection } from './workMap.js';
import { labelLineOf } from './lineUnfold.js';

/** Design ma02 (José approved 01/12): the street's name inside its line, in white capitals with its length. */
describe('streetLabelText', () => {
  it('adds the layer percent after the length when there is one', () => {
    expect(streetLabelText({ name: 'Av. El Sol', lengthM: 276, percentText: '0 %' })).toBe('AV. EL SOL (276 m) · 0 %');
  });

  it('writes the name in capitals with the length in whole metres', () => {
    expect(streetLabelText({ name: 'Jr. Progreso', lengthM: 284.4 })).toBe('JR. PROGRESO (284 m)');
  });

  it('shortens the street kind the way the design writes it', () => {
    expect(streetLabelText({ name: 'Jirón Progreso', lengthM: 284.6 })).toBe('JR. PROGRESO (285 m)');
    expect(streetLabelText({ name: 'Avenida El Descanso', lengthM: 410 })).toBe('AV. EL DESCANSO (410 m)');
    expect(streetLabelText({ name: 'calle San Martín', lengthM: 98 })).toBe('CA. SAN MARTÍN (98 m)');
    expect(streetLabelText({ name: 'Pasaje Los Olivos', lengthM: 61 })).toBe('PSJE. LOS OLIVOS (61 m)');
  });

  it('keeps a name that only starts like a kind and tidies the spaces', () => {
    expect(streetLabelText({ name: '  Avenidas   del Sur ', lengthM: 12 })).toBe('AVENIDAS DEL SUR (12 m)');
  });

  it('writes the thousands without a separator the map font might lack', () => {
    expect(streetLabelText({ name: 'Av. Grau', lengthM: 1279.5 })).toBe('AV. GRAU (1280 m)');
  });

  it('is empty for a street with no name, so no label is drawn', () => {
    expect(streetLabelText({ name: '   ', lengthM: 120 })).toBe('');
  });

  it('leaves out a length that is not a positive number', () => {
    expect(streetLabelText({ name: 'Jr. Monje', lengthM: 0 })).toBe('JR. MONJE');
    expect(streetLabelText({ name: 'Jr. Monje', lengthM: Number.NaN })).toBe('JR. MONJE');
  });
});

describe('streetNameVariants', () => {
  it('lowercases and spells the kind every common way, so the base map name matches', () => {
    expect(streetNameVariants('Jr. Progreso')).toEqual(expect.arrayContaining(['jr. progreso', 'jr progreso', 'jirón progreso', 'jiron progreso']));
    expect(streetNameVariants('JIRÓN PROGRESO')).toContain('jr. progreso');
  });

  it('gives only the plain name when it has no kind', () => {
    expect(streetNameVariants('Los Pinos')).toEqual(['los pinos']);
  });

  it('gives nothing for a blank name', () => {
    expect(streetNameVariants('  ')).toEqual([]);
  });
});

describe('labeledStreetNames', () => {
  it('collects the variants of the labeled lines once, skipping lines without a label', () => {
    const lines = [
      { streetId: 'a', color: '#000000', coordinates: [], label: { name: 'Jr. Monje', lengthM: 10 } },
      { streetId: 'b', color: '#000000', coordinates: [], label: { name: 'jr. monje', lengthM: 10 } },
      { streetId: 'c', color: '#000000', coordinates: [] },
    ];
    const names = labeledStreetNames(lines);
    expect(names).toContain('jirón monje');
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('labeledLinesOf', () => {
  it('keeps the labeled lines of every group, in order, and skips a missing group', () => {
    const named = { streetId: 'a', color: '#000000', coordinates: [], label: { name: 'Jr. Monje', lengthM: 10 } };
    const bare = { streetId: 'b', color: '#000000', coordinates: [] };
    expect(labeledLinesOf([named, bare], undefined, [{ ...named, streetId: 'c' }]).map((line) => line.streetId)).toEqual(['a', 'c']);
  });
});

describe('streetNamesOf', () => {
  it('gives the labeled lines and the base map names they replace', () => {
    const named = { streetId: 'a', color: '#000000', coordinates: [], label: { name: 'Av. Grau', lengthM: 10 } };
    const result = streetNamesOf([named], [{ streetId: 'b', color: '#000000', coordinates: [] }]);
    expect(result.lines).toEqual([named]);
    expect(result.names).toContain('avenida grau');
  });
});

describe('basemapNameFilter', () => {
  it('hides the base map name of our streets, compared in lowercase', () => {
    expect(basemapNameFilter(['jr. monje'])).toEqual(['!', ['in', ['downcase', ['to-string', ['coalesce', ['get', 'name'], ['get', 'name:latin']]]], ['literal', ['jr. monje']]]]);
  });

  it('keeps the same shape with no streets, so a map can switch it back', () => {
    expect(basemapNameFilter([])[0]).toBe('!');
  });
});

describe('the street label on the line', () => {
  it('sits at the middle of the whole line in plain white bold capitals with no halo (José 01/12), grey when the line says so', () => {
    // 'line' cuts the line at every tile edge and needs the label to fit in one piece: a 261 m street split
    // in the middle lost its label at zoom 16 (gl-js harness 01/12, same rule as the APK); 'line-center' does not cut it.
    expect(STREET_LABEL_LAYOUT['symbol-placement']).toBe('line-center');
    expect(STREET_LABEL_LAYOUT['text-font']).toEqual(['Noto Sans Bold']);
    expect(STREET_LABEL_PAINT['text-color']).toEqual(['coalesce', ['get', 'labelColor'], MAP_WHITE]);
    expect(STREET_LABEL_PAINT['text-halo-width']).toBe(0);
  });

  it('carries the label text on the line feature only when the line has a name', () => {
    const collection = workMapCollection([
      { streetId: 'a', color: '#ff6a00', coordinates: [[-77, -12], [-76.99, -12]], label: { name: 'Jr. Progreso', lengthM: 284 } },
      { streetId: 'b', color: '#ff6a00', coordinates: [[-77, -12], [-76.99, -12]] },
    ]);
    expect(collection.features[0]?.properties).toMatchObject({ label: 'JR. PROGRESO (284 m)' });
    expect(collection.features[1]?.properties).not.toHaveProperty('label');
  });

  it('reads lines whole across tile edges, so each street has one middle', () => {
    expect(STREET_LABEL_SOURCE_BUFFER).toBe(512);
  });

  it('carries the text each zoom shows and the layer reads it by zoom', () => {
    const collection = workMapCollection([{ streetId: 'a', color: '#ff6a00', coordinates: lineOf(261), label: { name: 'Psje. Las Flores', lengthM: 261, percentText: '0 %' } }]);
    const properties = collection.features[0]?.properties as Record<string, unknown>;
    for (const zoom of STREET_LABEL_ZOOMS) expect(typeof properties[`label${zoom}`]).toBe('string');
    expect(STREET_LABEL_LAYOUT['text-field']).toEqual(['step', ['zoom'], ['get', 'label14'], 15, ['get', 'label15'], 16, ['get', 'label16'], 17, ['get', 'label17'], 18, ['get', 'label18']]);
  });
});

const LIMA_LAT = -12.23;
const METERS_PER_DEGREE = 111_320;
/** A straight east-west line of `lengthM` at Pachacámac's latitude. */
const lineOf = (lengthM: number): Array<[number, number]> => [[-76.86, LIMA_LAT], [-76.86 + lengthM / (METERS_PER_DEGREE * Math.cos((LIMA_LAT * Math.PI) / 180)), LIMA_LAT]];

/** APK 01/12: «Psje. Las Flores» lost its label once the % joined it; the label must fit along its line or get shorter. */
describe('a label that fits its line', () => {
  // José 01/12: one format only; the shorter one read «JR. COMERCIO · 261 m» next to «JR. LOS PINOS (261 m) · 0 %».
  it('has the full text, then name and length in the same format, then the name alone', () => {
    expect(streetLabelVariants({ name: 'Av. El Sol', lengthM: 276, percentText: '0 %' })).toEqual(['AV. EL SOL (276 m) · 0 %', 'AV. EL SOL (276 m)', 'AV. EL SOL']);
    expect(streetLabelVariants({ name: 'Jirón Comercio', lengthM: 260.8 })).toEqual(['JR. COMERCIO (261 m)', 'JR. COMERCIO']);
    expect(streetLabelVariants({ name: 'Av. El Sol', lengthM: 0 })).toEqual(['AV. EL SOL']);
    expect(streetLabelVariants({ name: ' ', lengthM: 10 })).toEqual([]);
  });

  it('grows its letters with the zoom as the layer does', () => {
    expect(streetLabelSizeAt(14)).toBe(9);
    expect(streetLabelSizeAt(18)).toBe(12);
    expect(streetLabelSizeAt(20)).toBe(12);
    expect(streetLabelSizeAt(16)).toBeCloseTo(10.5);
  });

  it('fits a short label on a long line and not a long label on a short line', () => {
    expect(labelFitsAt('JR. LOS PINOS (261 m) · 0 %', 261, LIMA_LAT, 16)).toBe(true);
    expect(labelFitsAt('JR. LOS PINOS (261 m) · 0 %', 261, LIMA_LAT, 15)).toBe(false);
    expect(labelFitsAt('JR. LOS PINOS', 261, LIMA_LAT, 15)).toBe(true);
  });

  it('picks the longest text that fits at each zoom, and none where even the name does not', () => {
    const byZoom = streetLabelsByZoom({ name: 'Psje. Las Flores', lengthM: 261, percentText: '0 %' }, lineOf(261));
    expect(byZoom.label18).toBe('PSJE. LAS FLORES (261 m) · 0 %');
    expect(byZoom.label15).toBe('PSJE. LAS FLORES');
    expect(byZoom.label14).toBe('');
    const tiny = streetLabelsByZoom({ name: 'Jr. Paraíso', lengthM: 30 }, lineOf(30));
    expect(tiny.label14).toBe('');
  });

  it('measures the line it sits on, not the length written in the label', () => {
    const piece = streetLabelsByZoom({ name: 'Av. Grau', lengthM: 1280 }, lineOf(100));
    expect(piece.label16).toBe('AV. GRAU');
  });
});

describe('the number of a selected street (ma02)', () => {
  it('is a white circle of radius 11 with an ink ring of 2.5 and the number in ink', () => {
    expect(STREET_NUMBER_CIRCLE_PAINT).toEqual({ 'circle-radius': 11, 'circle-color': MAP_WHITE, 'circle-stroke-color': MAP_INK, 'circle-stroke-width': 2.5 });
    expect(STREET_NUMBER_TEXT_LAYOUT['text-field']).toEqual(['get', 'label']);
    expect(STREET_NUMBER_TEXT_PAINT['text-color']).toBe(MAP_INK);
  });

  it('a street being worked places its label before a muted street of the area', () => {
    expect(STREET_LABEL_LAYOUT['symbol-sort-key']).toEqual(['case', ['==', ['get', 'tone'], 'area'], 1, 0]);
  });

  it('the number always shows and claims its circle, so no base map name is written over it (José 01/12)', () => {
    expect(STREET_NUMBER_TEXT_LAYOUT['text-allow-overlap']).toBe(true);
    expect(STREET_NUMBER_TEXT_LAYOUT['text-ignore-placement']).toBe(false);
    const claimed = STREET_NUMBER_TEXT_LAYOUT['text-size'] / 2 + STREET_NUMBER_TEXT_LAYOUT['text-padding'];
    expect(claimed).toBeGreaterThanOrEqual(STREET_NUMBER_CIRCLE_PAINT['circle-radius'] + STREET_NUMBER_CIRCLE_PAINT['circle-stroke-width'] / 2);
  });

  it('paints in HSL, never a hex literal', () => {
    expect(MAP_INK).toMatch(/^hsl\(/);
    expect(MAP_WHITE).toMatch(/^hsl\(/);
  });
});

/** Web harness 01/12: a 3 m jog where two ways meet sat at the middle of the line and the label was dropped. */
describe('the line a label sits on', () => {
  const NE = { lng: -76.85779809951782, lat: -12.228077989692707 };
  const JOG = { lng: -76.85855984687805, lat: -12.228722842393069 };
  const P = { lng: -76.85856521129608, lat: -12.228749055884194 };
  const SW = { lng: -76.86037302017212, lat: -12.230295647260249 };
  it('drops a jog of a few metres and keeps both ends', () => {
    expect(labelLineOf([NE, JOG, P, SW])).toEqual([NE, JOG, SW]);
  });

  it('keeps a gentle bend', () => {
    const bend = [{ lng: -77, lat: -12 }, { lng: -76.999, lat: -12 }, { lng: -76.998, lat: -11.9998 }];
    expect(labelLineOf(bend)).toEqual(bend);
  });

  // APK 01/12: a label at the middle of a sharp turn breaks MapLibre's angle limit and is dropped.
  it('sits on the longest run between sharp turns', () => {
    const corner = [{ lng: -77, lat: -12 }, { lng: -76.999, lat: -12 }, { lng: -76.999, lat: -11.998 }];
    expect(labelLineOf(corner)).toEqual([{ lng: -76.999, lat: -12 }, { lng: -76.999, lat: -11.998 }]);
  });

  it('the labeled lines carry that smooth line, the drawn line keeps every point', () => {
    const line = { streetId: 'p', color: MAP_INK, coordinates: [NE, JOG, P, SW].map((point) => [point.lng, point.lat] as [number, number]), label: { name: 'Jr. Paraíso', lengthM: 374 } };
    expect(labeledLinesOf([line])[0]?.coordinates).toHaveLength(3);
    expect(line.coordinates).toHaveLength(4);
  });
});

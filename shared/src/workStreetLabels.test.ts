import { describe, expect, it } from 'vitest';
import {
  basemapNameFilter, STREET_LABEL_LAYOUT, STREET_LABEL_PAINT, STREET_NUMBER_CIRCLE_PAINT, STREET_NUMBER_TEXT_LAYOUT, STREET_NUMBER_TEXT_PAINT,
  labeledLinesOf, labeledStreetNames, streetLabelText, streetNamesOf, streetNameVariants, MAP_INK, MAP_WHITE,
} from './workStreetLabels.js';
import { workMapCollection } from './workMap.js';

/** Design ma02 (José approved 01/12): the street's name inside its line, in white capitals with its length. */
describe('streetLabelText', () => {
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
  it('runs along the line in white bold capitals, its halo in the line colour', () => {
    expect(STREET_LABEL_LAYOUT['symbol-placement']).toBe('line');
    expect(STREET_LABEL_LAYOUT['text-font']).toEqual(['Noto Sans Bold']);
    expect(STREET_LABEL_PAINT['text-color']).toBe(MAP_WHITE);
    expect(STREET_LABEL_PAINT['text-halo-color']).toEqual(['get', 'color']);
  });

  it('carries the label text on the line feature only when the line has a name', () => {
    const collection = workMapCollection([
      { streetId: 'a', color: '#ff6a00', coordinates: [[-77, -12], [-76.99, -12]], label: { name: 'Jr. Progreso', lengthM: 284 } },
      { streetId: 'b', color: '#ff6a00', coordinates: [[-77, -12], [-76.99, -12]] },
    ]);
    expect(collection.features[0]?.properties).toMatchObject({ label: 'JR. PROGRESO (284 m)' });
    expect(collection.features[1]?.properties).not.toHaveProperty('label');
  });
});

describe('the number of a selected street (ma02)', () => {
  it('is a white circle of radius 11 with an ink ring of 2.5 and the number in ink', () => {
    expect(STREET_NUMBER_CIRCLE_PAINT).toEqual({ 'circle-radius': 11, 'circle-color': MAP_WHITE, 'circle-stroke-color': MAP_INK, 'circle-stroke-width': 2.5 });
    expect(STREET_NUMBER_TEXT_LAYOUT['text-field']).toEqual(['get', 'label']);
    expect(STREET_NUMBER_TEXT_PAINT['text-color']).toBe(MAP_INK);
  });

  it('paints in HSL, never a hex literal', () => {
    expect(MAP_INK).toMatch(/^hsl\(/);
    expect(MAP_WHITE).toMatch(/^hsl\(/);
  });
});

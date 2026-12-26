import { describe, expect, it } from 'vitest';
import type { WorkMapStreet } from './workMap.js';
import { BARE_COLOR, bareLinesOf, STATION_DOT_GLYPH, STATION_STEP_M, STATION_TEXT_LAYOUT, stationMarkCollection, stationMarksOf, visibleStationMarks } from './workMapStations.js';

/** Audit 08/11 item 10: the designs write the stations on the road (0+000, 0+100…), not only numbered pins. */
const M_PER_DEG_LNG = 111_195 * Math.cos((12 * Math.PI) / 180);
const street = (id: string, lengthM: number): WorkMapStreet => ({ id, name: id, lengthM, line: [{ lat: -12, lng: -77 }, { lat: -12, lng: -77 + lengthM / M_PER_DEG_LNG }] });

describe('stationMarksOf', () => {
  it('marks the start, every hundred metres and the end', () => {
    const marks = stationMarksOf([street('a', 250)]);
    expect(STATION_STEP_M).toBe(100);
    expect(marks.map((mark) => mark.label)).toEqual(['0+000', '0+100', '0+200', '0+250']);
    expect(marks[1].lng).toBeCloseTo(-77 + 100 / M_PER_DEG_LNG, 6);
    expect(marks[1].lat).toBeCloseTo(-12, 6);
  });

  it('an end too close to the last mark is not written twice over it', () => {
    expect(stationMarksOf([street('a', 210)]).map((mark) => mark.label)).toEqual(['0+000', '0+100', '0+210']);
    expect(stationMarksOf([street('a', 205)]).map((mark) => mark.label)).toEqual(['0+000', '0+100', '0+205']);
    expect(stationMarksOf([street('a', 120)]).map((mark) => mark.label)).toEqual(['0+000', '0+120']);
  });

  it('José 26/12: a tramo that goes on from the previous one\'s end carries its chained stations on the road', () => {
    // Arrange
    const first = street('a', 250);
    const end = first.line[1]!;
    const second: WorkMapStreet = { id: 'b', name: 'b', lengthM: 160, line: [end, { lat: end.lat, lng: end.lng + 160 / M_PER_DEG_LNG }] };
    // Act
    const marks = visibleStationMarks([first, second], ['b']);
    // Assert
    expect(marks.map((mark) => mark.label)).toEqual(['0+250', '0+300', '0+410']);
    expect(marks[1]!.lng).toBeCloseTo(end.lng + 50 / M_PER_DEG_LNG, 6);
  });

  it('a street without a line gives no marks', () => {
    expect(stationMarksOf([{ id: 'x', name: 'x', lengthM: 100, line: [] }])).toEqual([]);
  });

  it('as points MapLibre reads', () => {
    const collection = stationMarkCollection(stationMarksOf([street('a', 120)]));
    expect(collection.features[0]).toEqual({ type: 'Feature', properties: { label: '0+000' }, geometry: { type: 'Point', coordinates: [-77, -12] } });
  });
});

describe('bareLinesOf: the part of a street no stretch covers (audit item 15)', () => {
  const map = { streets: [street('a', 200), street('b', 100)], scopes: [{ id: 'c', streetId: 'a', fromM: 0, toM: 120, workIds: ['w'] }] };

  it('draws what is left of a street with stretches; a street without any is drawn whole already', () => {
    const lines = bareLinesOf(map);
    expect(lines.map((line) => [line.streetId, line.fromM, line.toM])).toEqual([['a', 120, 200]]);
    expect(lines[0].color).toBe(BARE_COLOR);
  });

  it('a street covered end to end leaves nothing', () => {
    expect(bareLinesOf({ ...map, streets: [street('a', 120)] })).toEqual([]);
  });
});

/** APK 01/12: the «0+100» dot sat on a street label. The dot is now part of the symbol, so it gives way with its chainage. */
describe('a station on the map', () => {
  it('draws its dot and its chainage as one symbol that never overlaps a label', () => {
    expect(STATION_TEXT_LAYOUT['text-field']).toEqual(['format', STATION_DOT_GLYPH, {}, '\n', {}, ['get', 'label'], {}]);
    expect(STATION_TEXT_LAYOUT['text-allow-overlap']).toBe(false);
    expect(STATION_TEXT_LAYOUT['text-anchor']).toBe('center');
  });

  it('keeps the dot on the point: the first of two lines, moved down by half the block', () => {
    expect(STATION_TEXT_LAYOUT['text-offset']).toEqual([0, STATION_TEXT_LAYOUT['text-line-height'] / 2]);
  });
});

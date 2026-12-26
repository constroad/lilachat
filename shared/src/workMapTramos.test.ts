import { describe, expect, it } from 'vitest';
import type { WorkMapPoint, WorkMapStreet } from './workMap.js';
import { boardTramosOf, tramoEndsCollection, tramoEndsOf, tramoFocusOf, tramoRecordLabel, tramoRowLine, tramoRowsOf, tramoSpansOf, tramoTitleOf, TRAMO_END_LAYOUTS } from './workMapTramos.js';

/** José 26/12: «muestra tramo 1 y tramo 2 pero no sé dónde comienzan y terminan» (designs pm-04, pm-05). */
const ORIGIN: WorkMapPoint = { lat: -11.56, lng: -77.24 };
const METERS_PER_DEG_LAT = 111_195;
/** A point `east` and `north` metres away, flat at street scale. */
const moved = (from: WorkMapPoint, east: number, north = 0): WorkMapPoint => ({
  lat: from.lat + north / METERS_PER_DEG_LAT,
  lng: from.lng + east / (METERS_PER_DEG_LAT * Math.cos((from.lat * Math.PI) / 180)),
});
const street = (id: string, name: string, line: WorkMapPoint[]): WorkMapStreet => ({ id, name, line, lengthM: 0 });
const T1_END = moved(ORIGIN, 702);
const tramo1 = street('s1', 'Tramo 1', [ORIGIN, moved(ORIGIN, 400), T1_END]);
const tramo2 = street('s2', 'Tramo 2', [moved(T1_END, 5), moved(T1_END, 5, -911)]);

describe('tramoSpansOf', () => {
  it('chains the stations: a tramo that starts where the previous one ends goes on from its end', () => {
    // Act
    const [first, second] = tramoSpansOf([tramo1, tramo2]);
    // Assert
    expect(first).toMatchObject({ streetId: 's1', number: 1, badge: 'T1', fromM: 0, continues: false });
    expect(Math.round(first!.toM)).toBe(702);
    expect(second).toMatchObject({ streetId: 's2', number: 2, badge: 'T2', continues: true });
    expect(second!.fromM).toBe(first!.toM);
    expect(Math.round(second!.lengthM)).toBe(911);
    expect(Math.round(second!.toM)).toBe(1613);
  });

  it('a tramo that starts elsewhere (more than 15 m off) starts its own 0+000', () => {
    // Arrange
    const apart = street('s3', 'Jr. Lima', [moved(T1_END, 40), moved(T1_END, 40, 300)]);
    // Act
    const spans = tramoSpansOf([tramo1, apart]);
    // Assert
    expect(spans[1]).toMatchObject({ fromM: 0, continues: false });
    expect(Math.round(spans[1]!.toM)).toBe(300);
  });

  it('streets all named «Tramo N» go by their number, whatever order Portal sends them in', () => {
    expect(tramoSpansOf([tramo2, tramo1]).map((span) => span.streetId)).toEqual(['s1', 's2']);
  });

  it('a street with a single point has no length and does not move the chain', () => {
    // Arrange
    const dot = street('s9', 'Punto', [moved(ORIGIN, 0, 500)]);
    // Act
    const spans = tramoSpansOf([dot, tramo1]);
    // Assert
    expect(spans[0]).toMatchObject({ fromM: 0, toM: 0, lengthM: 0, continues: false });
    expect(spans[1]).toMatchObject({ fromM: 0, continues: false });
  });

  it('Portal\'s length wins over the line\'s, so the end reads like the line\'s «(702 m)» label', () => {
    const [span] = tramoSpansOf([{ ...tramo1, lengthM: 705.4 }]);
    expect(span!.toM).toBe(705.4);
  });

  it('no streets, no tramos', () => {
    expect(tramoSpansOf([])).toEqual([]);
  });
});

describe('tramoEndsOf', () => {
  it('each tramo has a circle at its start and a square at its end, each with a cap across the line', () => {
    // Arrange
    const apart = street('s3', 'Jr. Lima', [moved(T1_END, 400), moved(T1_END, 400, 300)]);
    // Act
    const ends = tramoEndsOf([tramo1, apart], tramoSpansOf([tramo1, apart]));
    // Assert
    expect(ends.points.map((point) => `${point.kind}-${point.badge}`)).toEqual(['start-T1', 'end-T1', 'start-T2', 'end-T2']);
    expect(ends.labels.map((label) => label.text)).toEqual(['Inicio T1 · 0+000', 'Fin T1 · 0+702', 'Inicio T2 · 0+000', 'Fin T2 · 0+300']);
    expect(ends.caps).toHaveLength(4);
  });

  it('where one tramo ends and the next begins, one shared label «Fin T1 · Inicio T2 · 0+702»', () => {
    // Act
    const ends = tramoEndsOf([tramo1, tramo2], tramoSpansOf([tramo1, tramo2]));
    // Assert
    expect(ends.labels.map((label) => label.text)).toEqual(['Inicio T1 · 0+000', 'Fin T1 · Inicio T2 · 0+702', 'Fin T2 · 1+613']);
    // One marker at the joint: tramo 1's square (with a dot inside), never a square and a circle side by side.
    expect(ends.points.map((point) => `${point.kind}-${point.badge}-${point.shared}`)).toEqual(['start-T1-false', 'end-T1-true', 'end-T2-false']);
    expect(ends.caps).toHaveLength(3);
  });

  it('a cap crosses the line at its end: perpendicular, about 24 m long, centred on the end', () => {
    // Act
    const [cap] = tramoEndsOf([tramo1], tramoSpansOf([tramo1])).caps;
    // Assert: tramo 1 runs east, so its start cap runs north-south through the origin.
    const [[lngA, latA], [lngB, latB]] = cap!.coordinates;
    expect(lngA).toBeCloseTo(ORIGIN.lng, 6);
    expect(lngB).toBeCloseTo(ORIGIN.lng, 6);
    expect(Math.round(Math.abs(latA - latB) * METERS_PER_DEG_LAT)).toBe(24);
    expect((latA + latB) / 2).toBeCloseTo(ORIGIN.lat, 7);
  });

  it('a single point gets only its start: no end, no cap', () => {
    // Arrange
    const dot = street('s9', 'Punto', [ORIGIN]);
    // Act
    const ends = tramoEndsOf([dot], tramoSpansOf([dot]));
    // Assert
    expect(ends.points.map((point) => point.kind)).toEqual(['start']);
    expect(ends.caps).toEqual([]);
    expect(ends.labels.map((label) => label.text)).toEqual(['Inicio T1 · 0+000']);
  });

  it('only the shown tramos are drawn, with the numbers of the whole chain', () => {
    // Act
    const ends = tramoEndsOf([tramo1, tramo2], tramoSpansOf([tramo1, tramo2]), ['s2']);
    // Assert: with tramo 1 hidden, tramo 2 says its own start.
    expect(ends.labels.map((label) => label.text)).toEqual(['Inicio T2 · 0+702', 'Fin T2 · 1+613']);
  });

  it('as a GeoJSON collection each feature carries its kind for the layers to filter', () => {
    // Act
    const collection = tramoEndsCollection(tramoEndsOf([tramo1], tramoSpansOf([tramo1])));
    // Assert
    expect(collection.features.map((feature) => feature.properties.kind)).toEqual(['cap', 'cap', 'start', 'end', 'label', 'label']);
    expect(collection.features.find((feature) => feature.properties.kind === 'label')?.properties.label).toBe('Inicio T1 · 0+000');
  });
});

describe('the list of tramos in the sheet (pm-04)', () => {
  it('«0+702 → 1+613 · 911 m»', () => {
    const [, second] = tramoSpansOf([tramo1, tramo2]);
    expect(tramoRowLine(second!)).toBe('0+702 → 1+613 · 911 m');
  });

  it('a street named «Tramo 2» reads as it is; any other name carries its badge', () => {
    const [first] = tramoSpansOf([tramo1]);
    const [named] = tramoSpansOf([street('s3', 'Av. El Sol', tramo1.line)]);
    expect(tramoTitleOf(first!)).toBe('Tramo 1');
    expect(tramoTitleOf(named!)).toBe('T1 · Av. El Sol');
  });
});

describe('tramoRowsOf', () => {
  it('the layer\'s streets in the chain\'s order, with its figures; a street outside the layer is not listed', () => {
    // Arrange
    const spans = tramoSpansOf([tramo1, tramo2]);
    const figures = [{ streetId: 's2', amount: '5 466 de 5 466 m²', percent: 100, percentText: '100 %' }, { streetId: 'otra', amount: '0 de 10 m', percent: 0, percentText: '0 %' }];
    // Act
    const rows = tramoRowsOf(spans, figures);
    // Assert
    expect(rows.map(({ span: _span, ...row }) => row)).toEqual([{ streetId: 's2', title: 'Tramo 2', line: '0+702 → 1+613 · 911 m', amount: '5 466 de 5 466 m²', percent: 100, percentText: '100 %' }]);
    expect(tramoRecordLabel(rows[0]!)).toBe('Registrar avance en Tramo 2');
  });
});

describe('tramoFocusOf (pm-05: the tramo picked, zoomed in)', () => {
  it('the stations every 200 m along it, chained, none within 120 m of its ends, and the frame around it', () => {
    // Arrange
    const [, second] = tramoSpansOf([tramo1, tramo2]);
    // Act
    const focus = tramoFocusOf(tramo2, second!);
    // Assert: 0+800 is 98 m from the start at 0+702, so it would crowd the joint.
    expect(focus.stations.map((station) => station.label)).toEqual(['1+000', '1+200', '1+400']);
    expect(focus.line).toHaveLength(2);
    const [[west, south], [east, north]] = focus.frame;
    expect(west).toBeLessThanOrEqual(east);
    expect(south).toBeLessThan(north);
  });

  it('a single point has no stations and frames itself', () => {
    const dot = street('s9', 'Punto', [ORIGIN]);
    const focus = tramoFocusOf(dot, tramoSpansOf([dot])[0]!);
    expect(focus.stations).toEqual([]);
    expect(focus.frame).toEqual([[ORIGIN.lng, ORIGIN.lat], [ORIGIN.lng, ORIGIN.lat]]);
  });
});

describe('boardTramosOf (the board, APK and web)', () => {
  const figures = [{ streetId: 's1', amount: '702 de 702 m', percent: 100, percentText: '100 %' }, { streetId: 's2', amount: '0 de 911 m', percent: 0, percentText: '0 %' }];

  it('nothing picked: every end of the shown tramos, the rows, no glow', () => {
    const board = boardTramosOf([tramo1, tramo2], ['s1', 's2'], figures, null);
    expect(board.rows.map((row) => row.title)).toEqual(['Tramo 1', 'Tramo 2']);
    expect(board.picked).toBeNull();
    expect(board.map.focus).toBeNull();
    expect(board.map.ends.labels).toHaveLength(3);
  });

  it('a picked tramo brings its glow and stations; one outside the layer is never picked', () => {
    expect(boardTramosOf([tramo1, tramo2], ['s1', 's2'], figures, 's2').map.focus?.stations.map((station) => station.label)).toEqual(['1+000', '1+200', '1+400']);
    expect(boardTramosOf([tramo1, tramo2], ['s1', 's2'], figures.slice(0, 1), 's2').picked).toBeNull();
  });
});

describe('where each label sits (off the line, toward the inside of the tramos)', () => {
  const anchors = (streets: WorkMapStreet[]) => tramoEndsOf(streets, tramoSpansOf(streets)).labels.map((label) => `${label.text}: ${label.anchor}`);

  it('on a road running east-west a label goes above or below it, never on it; on one running north-south, beside it', () => {
    // Act: tramo 1 runs east along the north edge of the pair; tramo 2 runs south along its east edge.
    const placed = anchors([tramo1, tramo2]);
    // Assert: below tramo 1 and stretching toward its middle; tramo 2's end on its west side.
    expect(placed).toEqual(['Inicio T1 · 0+000: top-left', 'Fin T1 · Inicio T2 · 0+702: top-right', 'Fin T2 · 1+613: right']);
  });

  it('a lone tramo running east has its labels above it, each stretching toward the other end', () => {
    expect(anchors([tramo1])).toEqual(['Inicio T1 · 0+000: bottom-left', 'Fin T1 · 0+702: bottom-right']);
  });

  it('a lone tramo running north-south has its labels on its east side; a single point, too', () => {
    const northSouth = street('s4', 'Tramo 1', [ORIGIN, moved(ORIGIN, 0, 300)]);
    expect(anchors([northSouth])).toEqual(['Inicio T1 · 0+000: left', 'Fin T1 · 0+300: left']);
    expect(anchors([street('s9', 'Punto', [ORIGIN])])).toEqual(['Inicio T1 · 0+000: left']);
  });

  it('the label feature carries its anchor for the layer to place it', () => {
    const collection = tramoEndsCollection(tramoEndsOf([tramo1], tramoSpansOf([tramo1])));
    expect(collection.features.filter((feature) => feature.properties.kind === 'label').map((feature) => feature.properties.anchor)).toEqual(['bottom-left', 'bottom-right']);
  });
});

describe('a crowded map (the picked tramo zoomed in)', () => {
  it('the joint\'s label is placed first, so «Fin T1 · Inicio T2» wins over «Inicio T1»', () => {
    const collection = tramoEndsCollection(tramoEndsOf([tramo1, tramo2], tramoSpansOf([tramo1, tramo2])));
    const ranks = collection.features.filter((feature) => feature.properties.kind === 'label').map((feature) => `${feature.properties.label}: ${feature.properties.rank}`);
    expect(ranks).toEqual(['Inicio T1 · 0+000: 1', 'Fin T1 · Inicio T2 · 0+702: 0', 'Fin T2 · 1+613: 1']);
  });
});

describe('the end squares on the map', () => {
  it('always drawn, and they hide a station label that would sit on top of them', () => {
    for (const layout of TRAMO_END_LAYOUTS) {
      expect(layout['text-allow-overlap']).toBe(true);
      expect(layout['text-ignore-placement']).toBe(false);
    }
  });
});

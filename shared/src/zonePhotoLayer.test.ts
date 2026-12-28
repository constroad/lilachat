import { describe, expect, it } from 'vitest';
import { insidePolygon, layerCornersOf, layerCornersOn, layoutZoneLabels, rectTouchesPolygon, rectsOverlap, ZONE_LAYER_TO_PORTAL, zoneBurnLabels, zoneCoordsLine, zoneFrameOf, zoneGeometryWithLayer, zoneLayerFields, zoneLayerOf, zonePanelBox, zoneSideTexts, zoneStampLayer, zoneStampLines, zoneSummaryLine, type ZonePhotoLayer } from './zonePhotoLayer.js';

/** José's zone 1 in Aucallama (22/12): a 0,49 m² pothole, small in the middle of a portrait frame. */
const frame = { width: 390, height: 844 };
const pothole = [{ x: 150, y: 508 }, { x: 205, y: 528 }, { x: 247, y: 510 }, { x: 236, y: 470 }, { x: 178, y: 466 }];
const texts = zoneSideTexts([0.62, 0.95, 0.29, 0.59, 0.96]);
const stamp = { x: 0, y: 700, width: 330, height: 144 };

describe('layoutZoneLabels', () => {
  const placed = layoutZoneLabels({ corners: pothole, texts, frame, fontPx: 11, avoid: [stamp] });

  it('gives every side its pill, with the side number and its meters', () => {
    expect(placed.map((label) => label.text)).toEqual(['1 · 0,62 m', '2 · 0,95 m', '3 · 0,29 m', '4 · 0,59 m', '5 · 0,96 m']);
  });

  it('never covers the zone (José 22/12: «los chips tapan el bache»)', () => {
    placed.forEach((label) => expect(rectTouchesPolygon(label.box, pothole)).toBe(false));
  });

  it('keeps the pills apart, inside the frame and off the stamp', () => {
    placed.forEach((label, i) => {
      placed.slice(i + 1).forEach((other) => expect(rectsOverlap(label.box, other.box)).toBe(false));
      expect(label.box.x).toBeGreaterThanOrEqual(0);
      expect(label.box.y + label.box.height).toBeLessThanOrEqual(frame.height);
      expect(rectsOverlap(label.box, stamp)).toBe(false);
    });
  });

  it('points each pill to the middle of its own side, with a leader once it is pushed away', () => {
    expect(placed[0]!.anchor).toEqual({ x: 177.5, y: 518 });
    expect(placed.some((label) => label.leader)).toBe(true);
    placed.forEach((label) => {
      const { box, end } = label;
      expect(end.x >= box.x && end.x <= box.x + box.width && end.y >= box.y && end.y <= box.y + box.height).toBe(true);
    });
  });

  it('in a cramped photo, sits where it covers least: never on the figures’ panel (José 23/12)', () => {
    // The right side hugs the photo's edge: its pill finds no clear place and must not end on the panel.
    const zone = [{ x: 60, y: 80 }, { x: 292, y: 80 }, { x: 292, y: 300 }, { x: 60, y: 300 }];
    const panel = { x: 120, y: 0, width: 180, height: 70 };
    const cramped = layoutZoneLabels({ corners: zone, texts: ['1 · 2,20 m', '2 · 1,10 m', '3 · 2,20 m', '4 · 1,10 m'], frame: { width: 300, height: 400 }, fontPx: 11, avoid: [panel] });
    cramped.forEach((label) => expect(rectsOverlap(label.box, panel)).toBe(false));
  });

  it('lays out nothing for a broken ring', () => {
    expect(layoutZoneLabels({ corners: pothole.slice(0, 2), texts: texts.slice(0, 2), frame, fontPx: 11 })).toEqual([]);
    expect(layoutZoneLabels({ corners: pothole, texts: texts.slice(0, 4), frame, fontPx: 11 })).toEqual([]);
  });
});

describe('the polygon tests', () => {
  it('knows what is inside the zone and what crosses it', () => {
    expect(insidePolygon({ x: 200, y: 495 }, pothole)).toBe(true);
    expect(insidePolygon({ x: 100, y: 495 }, pothole)).toBe(false);
    expect(rectTouchesPolygon({ x: 190, y: 400, width: 20, height: 200 }, pothole)).toBe(true);
    expect(rectTouchesPolygon({ x: 10, y: 10, width: 50, height: 20 }, pothole)).toBe(false);
  });
});

describe('zoneFrameOf', () => {
  const corners = pothole.map((p) => ({ x: p.x / frame.width, y: p.y / frame.height }));
  const box = { width: 320, height: 330 };

  it('shows the photo whole at zoom 0', () => {
    const at = zoneFrameOf({ corners, photo: frame, box, zoom: 0 });
    expect(at.scale).toBeCloseTo(330 / 844, 5);
    expect(at.oy).toBeCloseTo(0, 5);
    expect(at.ox).toBeCloseTo((320 - 390 * at.scale) / 2, 5);
  });

  it('fills the box with the zone at zoom 1, and keeps every corner in view', () => {
    const at = zoneFrameOf({ corners, photo: frame, box, zoom: 1 });
    expect(at.scale).toBeGreaterThan(320 / 390);
    layerCornersOn(corners, frame, at).forEach((p) => {
      expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(box.width);
      expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(box.height);
    });
    expect(at.ox).toBeLessThanOrEqual(0);
    expect(at.ox + 390 * at.scale).toBeGreaterThanOrEqual(box.width);
  });

  it('eases between both, so the tap can animate it', () => {
    const scales = [0, 0.25, 0.5, 0.75, 1].map((zoom) => zoneFrameOf({ corners, photo: frame, box, zoom }).scale);
    scales.slice(1).forEach((scale, i) => expect(scale).toBeGreaterThan(scales[i]!));
  });
});

describe('the stamp lines', () => {
  it('writes the coordinates with five decimals and the GPS precision', () => {
    expect(zoneCoordsLine({ lat: -11.563124, lng: -77.170241, precision: 4.4 })).toBe('−11,56312, −77,17024 · ±4 m');
    expect(zoneCoordsLine(null)).toBeNull();
  });

  it('writes the figures, the m³ only with a thickness', () => {
    expect(zoneSummaryLine({ areaM2: 0.49, perimeterM: 3.41 })).toBe('Área 0,49 m² · Perímetro 3,41 m');
    expect(zoneSummaryLine({ areaM2: 0.49, perimeterM: 3.41, volumeM3: 0.0245 })).toBe('Área 0,49 m² · Perímetro 3,41 m · 0,025 m³');
  });

  it('writes the thickness beside its m³', () => {
    expect(zoneSummaryLine({ areaM2: 0.49, perimeterM: 3.41, volumeM3: 0.0098, thicknessCm: 2 })).toBe('Área 0,49 m² · Perímetro 3,41 m · Esp. 2 cm · 0,010 m³');
  });

  it('puts the figures first and always, the coordinates only while their switch is on', () => {
    const layer = { summary: 'Área 0,49 m²', coords: '−11,56312, −77,17024 · ±4 m' };
    expect(zoneStampLines({ ...layer, showCoords: true })).toEqual(['Área 0,49 m²', '−11,56312, −77,17024 · ±4 m']);
    expect(zoneStampLines({ ...layer, showCoords: false })).toEqual(['Área 0,49 m²']);
  });

  it('counts the panel’s height from its wrapped rows', () => {
    const one = zonePanelBox({ summary: 'Área 0,49 m²', coords: null, showCoords: false }, { width: 1000, height: 2000 })!;
    const two = zonePanelBox({ summary: 'Área 0,49 m²', coords: '−11,56312, −77,17024 · ±4 m', showCoords: true }, { width: 1000, height: 2000 })!;
    expect(one.x).toBe(0);
    expect(two.height - one.height).toBeCloseTo(50, 5);
    expect(zonePanelBox({ summary: '', coords: null, showCoords: false }, { width: 1000, height: 2000 })).toBeNull();
  });
});

describe('layerCornersOf', () => {
  it('turns the AR frame pixels into fractions of the photo', () => {
    const corners = pothole.map((p) => ({ ...p, visible: true }));
    expect(layerCornersOf(corners, frame)?.[0]).toEqual({ x: 0.3846, y: 0.6019 });
  });

  it('keeps no layer when a corner is off the photo', () => {
    expect(layerCornersOf([...pothole.slice(0, 4).map((p) => ({ ...p, visible: true })), { x: 0, y: 0, visible: false }], frame)).toBeNull();
    expect(layerCornersOf(undefined, frame)).toBeNull();
  });
});

describe('the layer in Portal’s geometria', () => {
  const round = (value: number) => Math.round(value * 10_000) / 10_000;
  const layer: ZonePhotoLayer = { corners: pothole.map((p) => ({ x: round(p.x / 390), y: round(p.y / 844) })), texts, summary: 'Área 0,49 m² · Perímetro 3,41 m', coords: '−11,56312, −77,17024 · ±4 m', showMeasures: false, showCoords: true, aspect: 0.4621 };

  it('goes and comes back the same, switches included', () => {
    const geometry = JSON.stringify({ v: 1, esquinas: [], lados: [], ...zoneLayerFields(layer) });
    expect(zoneLayerOf(geometry)).toEqual(layer);
  });

  it('reads an old zone (no photo layer) as none, and the switches on by default', () => {
    expect(zoneLayerOf('{"v":1}')).toBeNull();
    const fields = zoneLayerFields(layer) as { foto: unknown };
    expect(zoneLayerOf({ foto: fields.foto })?.showMeasures).toBe(true);
  });

  it('refuses a layer that does not pair corners with texts or carries markup', () => {
    const fields = zoneLayerFields(layer) as { foto: { rotulos: string[] } };
    expect(zoneLayerOf({ foto: { ...fields.foto, rotulos: texts.slice(1) } })).toBeNull();
    expect(zoneLayerOf({ foto: { ...fields.foto, rotulos: ['<b>1</b>', ...texts.slice(1)] } })).toBeNull();
  });
});

describe('Portal’s final shape (23/12: strict v1, aspect required, pills with their places)', () => {
  const layer: ZonePhotoLayer = { corners: pothole.map((p) => ({ x: p.x / 390, y: p.y / 844 })), texts, summary: 'Área 0,49 m²', coords: '−11,56312, −77,17024 · ±4 m', showMeasures: true, showCoords: true, aspect: 390 / 844 };

  it('carries the aspect, the corners rounded and each pill’s center and side middle as fractions', () => {
    const fields = zoneLayerFields(layer) as { foto: { aspecto: number; esquinas: { x: number }[]; rotulos: { t: string; x: number; y: number; ax: number; ay: number }[] } };
    expect(fields.foto.aspecto).toBe(0.4621);
    expect(fields.foto.esquinas[0]).toEqual({ x: 0.3846, y: 0.6019 });
    expect(fields.foto.rotulos.map((r) => r.t)).toEqual(texts);
    fields.foto.rotulos.forEach((r) => [r.x, r.y, r.ax, r.ay].forEach((v) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }));
    expect(fields.foto.rotulos[0]!.ax).toBeCloseTo(177.5 / 390, 3);
  });

  it('burns the pills clear of the stamp and the logo', () => {
    const frame = { width: 738, height: 1600 };
    zoneBurnLabels(layer, frame).forEach((label) => {
      expect(label.box.y + label.box.height).toBeLessThan(1600 * 0.85);
      expect(rectTouchesPolygon(label.box, layerCornersOn(layer.corners, frame, { scale: 1, ox: 0, oy: 0 }))).toBe(false);
    });
  });

  it('rides the geometry as data, and goes without it when it does not fit', () => {
    const geometry = '{"v":1,"esquinas":[],"lados":[]}';
    expect(ZONE_LAYER_TO_PORTAL).toBe(true);
    const sent = zoneGeometryWithLayer(geometry, layer)!;
    expect(JSON.parse(sent)).toMatchObject({ v: 1, mostrarMedidas: true });
    const huge = JSON.stringify({ v: 1, esquinas: [], lados: [], nota: 'x'.repeat(4090) });
    expect(zoneGeometryWithLayer(huge, layer)).toBe(huge);
  });

  it('the photo carries only the outline, whether or not the geometry took the layer (José 28/12: «solo deja las líneas y vértices»)', () => {
    expect(zoneStampLayer(layer)).toMatchObject({ corners: layer.corners, showMeasures: false, showCoords: false, summary: '' });
    expect(zoneStampLayer({ ...layer, showMeasures: true, showCoords: true })).toMatchObject({ showMeasures: false, showCoords: false, summary: '' });
  });

  it('the layer comes back from the geometry, for Portal\'s data', () => {
    const withLayer = JSON.stringify({ v: 1, ...zoneLayerFields(layer) });
    expect(zoneLayerOf(withLayer)?.texts).toEqual(texts);
    expect(zoneLayerOf(withLayer)?.aspect).toBe(0.4621);
  });
});

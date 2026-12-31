import { describe, expect, it } from 'vitest';
import type { WorkMapPoint, WorkMapStreet } from './workMap.js';
import { accuracyRingCollection, courseBetween, followAfter, followWaitText, GPS_WAIT_MS, gpsTimeoutMessage, headingConeCollection, ON_PLAN_MAX_M, placeOnPlan, planPlaceText } from './fieldFollow.js';

/**
 * José 30/12: «para que la ingeniera vaya caminando y vea el plano y dónde exactamente está ella». The chip says the
 * tramo, its station and how far from the axis she walks, with the stations the map itself paints (`workMapTramos`).
 */
const ORIGIN: WorkMapPoint = { lat: -11.553_1, lng: -77.194 };
const METERS_PER_DEG_LAT = 111_195;
/** A point `east` and `north` metres away, flat at street scale. */
const moved = (from: WorkMapPoint, east: number, north = 0): WorkMapPoint => ({
  lat: from.lat + north / METERS_PER_DEG_LAT,
  lng: from.lng + east / (METERS_PER_DEG_LAT * Math.cos((from.lat * Math.PI) / 180)),
});
const street = (id: string, name: string, line: WorkMapPoint[]): WorkMapStreet => ({ id, name, line, lengthM: 0 });

/** Like COPSAC: Tramo 2 ends where Tramo 3 starts (chained), and Tramo 4 starts 92 m before Tramo 3 ends. */
const T2_END = moved(ORIGIN, 0, 844);
const tramo2 = street('t2', 'Tramo 2', [ORIGIN, T2_END]);
const tramo3 = street('t3', 'Tramo 3', [T2_END, moved(T2_END, 0, 734)]);
const tramo4 = street('t4', 'Tramo 4', [moved(T2_END, 1.5, 642), moved(T2_END, 1.5, 642 + 1151)]);
const tramoAlone = street('t9', 'Tramo entre Etapa 1 y Etapa 2', [moved(ORIGIN, 600, 0), moved(ORIGIN, 600, -146)]);
const STREETS = [tramo2, tramo3, tramo4, tramoAlone];

describe('placeOnPlan', () => {
  it('names the nearest tramo, its chained station and the metres off its axis', () => {
    // Act: 482 m into Tramo 3, 2 m to the east of its axis.
    const place = placeOnPlan(STREETS, moved(T2_END, 2, 482));
    // Assert: Tramo 3 goes on from Tramo 2's end, so its station is 844 + 482.
    expect(place).toMatchObject({ kind: 'on', streetId: 't3', name: 'Tramo 3' });
    if (place.kind !== 'on') throw new Error('on the plan');
    expect(Math.round(place.stationM)).toBe(1326);
    expect(Math.round(place.alongM)).toBe(482);
    expect(Math.round(place.offAxisM)).toBe(2);
    expect(place.also).toBeUndefined();
  });

  it('a tramo that starts elsewhere keeps its own 0+000', () => {
    // Act
    const place = placeOnPlan(STREETS, moved(tramoAlone.line[0]!, -3, -40));
    // Assert
    expect(place).toMatchObject({ kind: 'on', streetId: 't9' });
    if (place.kind !== 'on') throw new Error('on the plan');
    expect(Math.round(place.stationM)).toBe(40);
  });

  it('on the overlap of two tramos it names the nearer and the other one too', () => {
    // Act: 700 m into Tramo 3, 58 m into Tramo 4 (they share 92 m of road).
    const place = placeOnPlan(STREETS, moved(T2_END, 0.5, 700));
    // Assert
    expect(place).toMatchObject({ kind: 'on', streetId: 't3' });
    if (place.kind !== 'on') throw new Error('on the plan');
    expect(place.also).toMatchObject({ streetId: 't4', name: 'Tramo 4' });
    expect(Math.round(place.also!.stationM)).toBe(58);
  });

  it('keeps the tramo it already named while the other is only a little nearer, so the chip does not flicker', () => {
    // Arrange: on the overlap, 1 m nearer Tramo 4's axis than Tramo 3's.
    const point = moved(T2_END, 1.2, 700);
    // Act
    const fresh = placeOnPlan(STREETS, point);
    const kept = placeOnPlan(STREETS, point, 't3');
    // Assert
    expect(fresh).toMatchObject({ streetId: 't4' });
    expect(kept).toMatchObject({ kind: 'on', streetId: 't3' });
  });

  it('far from every tramo it says so, with the nearest one and how far', () => {
    // Act
    const place = placeOnPlan(STREETS, moved(T2_END, 340, 200));
    // Assert
    expect(place).toMatchObject({ kind: 'far', streetId: 't3', name: 'Tramo 3' });
    if (place.kind !== 'far') throw new Error('far');
    expect(Math.round(place.offAxisM)).toBe(340);
    expect(place.offAxisM).toBeGreaterThan(ON_PLAN_MAX_M);
  });

  it('a map with no drawn tramo has nothing to say', () => {
    expect(placeOnPlan([street('x', 'Sin trazo', [ORIGIN])], ORIGIN)).toEqual({ kind: 'none' });
    expect(placeOnPlan([], ORIGIN)).toEqual({ kind: 'none' });
  });
});

describe('planPlaceText', () => {
  it('reads like the field writes it, with the GPS accuracy under it', () => {
    // Arrange
    const place = placeOnPlan(STREETS, moved(T2_END, 2, 482));
    // Act
    const text = planPlaceText(place, 6.4);
    // Assert
    expect(text.title).toBe('Tramo 3 · 1+326 · a 2 m del eje');
    expect(text.detail).toBe('482 m desde el inicio del tramo · GPS ±6 m');
  });

  it('on the axis it does not say «a 0 m»', () => {
    const text = planPlaceText(placeOnPlan(STREETS, moved(T2_END, 0.2, 100)), null);
    expect(text.title).toBe('Tramo 3 · 0+944 · sobre el eje');
    expect(text.detail).toBe('100 m desde el inicio del tramo');
  });

  it('names the other tramo of an overlap', () => {
    const text = planPlaceText(placeOnPlan(STREETS, moved(T2_END, 0.5, 700)), 4);
    expect(text.detail).toBe('700 m desde el inicio del tramo · también Tramo 4 · 0+058 · GPS ±4 m');
  });

  it('far: out of the tramos, how far from the nearest one, in km past a thousand metres', () => {
    expect(planPlaceText(placeOnPlan(STREETS, moved(T2_END, 340, 200)), 8)).toEqual({ title: 'Fuera de los tramos', detail: 'A 340 m de Tramo 3 · GPS ±8 m' });
    expect(planPlaceText(placeOnPlan(STREETS, moved(T2_END, -1840, 200)), null).detail).toBe('A 1,8 km de Tramo 3');
  });

  it('a poor fix says so instead of pretending', () => {
    expect(planPlaceText(placeOnPlan(STREETS, moved(T2_END, 2, 482)), 85).detail).toBe('482 m desde el inicio del tramo · GPS impreciso ±85 m');
  });

  it('no tramo drawn', () => {
    expect(planPlaceText({ kind: 'none' }, 5)).toEqual({ title: 'Sin tramos dibujados', detail: 'GPS ±5 m' });
  });
});

describe('courseBetween', () => {
  it('is the bearing of the walk once she moved a few metres', () => {
    expect(Math.round(courseBetween(ORIGIN, moved(ORIGIN, 0, 10))!)).toBe(0);
    expect(Math.round(courseBetween(ORIGIN, moved(ORIGIN, 10, 0))!)).toBe(90);
    expect(Math.round(courseBetween(ORIGIN, moved(ORIGIN, 0, -10))!)).toBe(180);
    expect(Math.round(courseBetween(ORIGIN, moved(ORIGIN, -10, 0))!)).toBe(270);
  });

  it('a step under the GPS noise has no direction', () => {
    expect(courseBetween(ORIGIN, moved(ORIGIN, 1, 1))).toBeNull();
  });
});

describe('the dot, its accuracy ring and its heading', () => {
  it('the ring is a closed circle of the accuracy radius around the fix', () => {
    // Act
    const ring = accuracyRingCollection(ORIGIN, 12);
    // Assert
    const coordinates = ring.features[0]!.geometry.coordinates[0]!;
    expect(coordinates[0]).toEqual(coordinates.at(-1));
    const [lng, lat] = coordinates[0]!;
    const north = (lat - ORIGIN.lat) * METERS_PER_DEG_LAT;
    const east = (lng - ORIGIN.lng) * METERS_PER_DEG_LAT * Math.cos((ORIGIN.lat * Math.PI) / 180);
    expect(Math.round(Math.hypot(north, east))).toBe(12);
  });

  it('no ring without a point or an accuracy', () => {
    expect(accuracyRingCollection(null, 12).features).toEqual([]);
    expect(accuracyRingCollection(ORIGIN, null).features).toEqual([]);
  });

  it('the heading cone opens ahead of the dot', () => {
    // Act: walking east.
    const cone = headingConeCollection(ORIGIN, 90);
    // Assert: every point of the cone is east of the dot or on it.
    const coordinates = cone.features[0]!.geometry.coordinates[0]!;
    expect(coordinates.every(([lng]) => lng! >= ORIGIN.lng - 1e-9)).toBe(true);
    expect(headingConeCollection(ORIGIN, null).features).toEqual([]);
  });
});

describe('followAfter', () => {
  it('«Seguirme» follows; panning the map lets go but keeps the dot live; a tap follows again; a tap while following stops', () => {
    expect(followAfter('off', 'tap')).toBe('follow');
    expect(followAfter('follow', 'pan')).toBe('loose');
    expect(followAfter('loose', 'tap')).toBe('follow');
    expect(followAfter('follow', 'tap')).toBe('off');
    expect(followAfter('off', 'pan')).toBe('off');
    expect(followAfter('loose', 'stop')).toBe('off');
  });
});

describe('«Recorrido» without a GPS fix (José 31/12: indoors it said «Buscando tu ubicación…» for ever, with no way out)', () => {
  it('waits a few seconds, then says why and offers «Reintentar»', () => {
    expect(followWaitText({ denied: false, hasFix: false, slow: false })).toEqual({ title: 'Buscando tu ubicación…', detail: null, retry: false });
    expect(followWaitText({ denied: false, hasFix: false, slow: true })).toEqual({ title: 'Sin señal de GPS', detail: 'Bajo techo el GPS no llega: sal a cielo abierto y toca «Reintentar».', retry: true });
  });

  it('the phone\'s location off says so, with «Reintentar»', () => {
    expect(followWaitText({ denied: false, hasFix: false, slow: true, off: true })).toEqual({ title: 'Ubicación apagada', detail: 'Actívala en el teléfono y toca «Reintentar».', retry: true });
  });

  it('a refused permission says so; with a fix there is nothing to wait for', () => {
    expect(followWaitText({ denied: true, hasFix: false, slow: true })).toMatchObject({ title: 'Sin permiso de ubicación', retry: false });
    expect(followWaitText({ denied: false, hasFix: true, slow: true })).toBeNull();
  });

  it('the coarse reading from the network is marked approximate', () => {
    expect(planPlaceText({ kind: 'none' }, 350, true).detail).toBe('Aproximada, sin GPS: ±350 m');
  });

  it('reports the wait once, with what was asked', () => {
    expect(gpsTimeoutMessage({ waitedMs: GPS_WAIT_MS, permission: 'granted', accuracy: 'BestForNavigation' })).toBe('gps_timeout: sin lectura del GPS en 15 s · permiso granted · precisión BestForNavigation');
  });
});

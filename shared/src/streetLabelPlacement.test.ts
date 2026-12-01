import { describe, expect, it } from 'vitest';
import type { WorkMapLine } from './workMap.js';
import { streetNameCollection } from './streetLabelPlacement.js';
import { streetNamesOf } from './workStreetLabels.js';

const LAT = -12.23;
const M_PER_DEG_LAT = 111_320;
const M_PER_DEG_LNG = M_PER_DEG_LAT * Math.cos((LAT * Math.PI) / 180);
/** A point `eastM` and `northM` metres from a corner in Pachacámac, as [lng, lat]. */
const at = (eastM: number, northM: number): [number, number] => [-76.86 + eastM / M_PER_DEG_LNG, LAT + northM / M_PER_DEG_LAT];
const street = (streetId: string, name: string, from: [number, number], to: [number, number], extra: Partial<WorkMapLine> = {}): WorkMapLine =>
  ({ streetId, color: '#FF6A00', coordinates: [from, to], label: { name, lengthM: 0 }, ...extra });

type Feature = ReturnType<typeof streetNameCollection>['features'][number];
const shownAt = (features: Feature[], zoom: number) => features.flatMap((feature) => {
  const text = (feature.properties as Record<string, unknown>)[`label${zoom}`];
  return typeof text === 'string' && text ? [text] : [];
});

/** APK 01/12: «Jr. Lima» crossed «Jr. Los Pinos» at both middles and the second name was dropped. */
describe('street names placed so none hides another', () => {
  it('two far apart streets keep their names, once each', () => {
    // Arrange
    const lines = [street('a', 'Jr. Comercio', at(0, 0), at(261, 0)), street('b', 'Jr. Los Pinos', at(0, -150), at(261, -150))];
    // Act
    const features = streetNameCollection(lines).features;
    // Assert
    expect(shownAt(features, 16)).toEqual(['JR. COMERCIO', 'JR. LOS PINOS']);
  });

  it('two streets crossing at their middles both keep a name: the second moves along its line', () => {
    const lines = [street('lima', 'Jr. Lima', at(0, 200), at(400, -200)), street('pinos', 'Jr. Los Pinos', at(0, 0), at(400, 0), { tone: 'area' })];
    const features = streetNameCollection(lines).features;
    expect(shownAt(features, 16)).toEqual(expect.arrayContaining(['JR. LIMA', 'JR. LOS PINOS']));
    expect(shownAt(features, 16)).toHaveLength(2);
  });

  it('a name that would touch a placed one takes a shorter text', () => {
    const lines = [
      street('comercio', 'Jr. Comercio', at(0, 0), at(261, 0), { label: { name: 'Jr. Comercio', lengthM: 261, percentText: '0 %' } }),
      street('naranjos', 'Jr. Los Naranjos', at(200, -40), at(380, 130), { label: { name: 'Jr. Los Naranjos', lengthM: 373, percentText: '0 %' } }),
    ];
    const naranjos = shownAt(streetNameCollection(lines).features, 16).find((text) => text.startsWith('JR. LOS NARANJOS'));
    expect(naranjos).toBe('JR. LOS NARANJOS');
  });

  it('the streets being worked are placed before the muted streets of the area', () => {
    const lines = [street('pinos', 'Jr. Los Pinos', at(0, 0), at(130, 0), { tone: 'area' }), street('lima', 'Jr. Lima', at(65, 60), at(65, -60))];
    const features = streetNameCollection(lines).features;
    expect(shownAt(features, 16)).toContain('JR. LIMA');
  });

  it('a street with no name gives no feature', () => {
    expect(streetNameCollection([{ streetId: 'x', color: '#FF6A00', coordinates: [at(0, 0), at(100, 0)] }]).features).toEqual([]);
  });

  it('a street left without a name gets one when the others can give way, and nobody loses theirs', () => {
    // «Marcar calles» on the APK (01/12): the selected «Jr. Lima» took its middle, where it crosses «Jr. Los Pinos».
    const area = (id: string, name: string, from: [number, number], to: [number, number]) => street(id, name, from, to, { tone: 'area', label: { name, lengthM: 261 } });
    const lines = [
      { ...street('lima', 'Jirón Lima', at(-26, 197), at(276, -160), { label: { name: 'Jirón Lima', lengthM: 475 } }), coordinates: [at(-26, 197), at(-8, 189), at(68, 66), at(151, -22), at(218, -105), at(276, -160)] },
      area('sol', 'Av. El Sol', at(0, 179), at(276, 163)),
      area('nar', 'Jirón Los Naranjos', at(182, 74), at(361, 238)),
      area('com', 'Jr. Comercio', at(0, 89), at(261, 89)),
      area('pinos', 'Jr. Los Pinos', at(0, 0), at(261, 0)),
      area('flores', 'Psje. Las Flores', at(0, -89), at(261, -89)),
    ];
    const shown = shownAt(streetNameCollection(lines).features, 16);
    for (const name of ['JR. LIMA', 'AV. EL SOL', 'JR. LOS NARANJOS', 'JR. COMERCIO', 'JR. LOS PINOS', 'PSJE. LAS FLORES']) expect(shown.some((text) => text.startsWith(name))).toBe(true);
  });
});

/**
 * APK 01/12, the service's own streets (Portal, through /api/service-work-map): «Jr. Los Naranjos» had no
 * name at zoom 16 on the phone and had it on the web. MapLibre Native (node harness, same style) dropped it
 * for the «JR. COMERCIO» piece ending where the two cross: its collision runs past the ends of the text.
 */
describe('names on the APK keep clear of each other past their ends', () => {
  const real = (id: string, name: string, lengthM: number, points: Array<[number, number]>): WorkMapLine =>
    ({ streetId: id, color: '#FF6A00', coordinates: points.map(([lat, lng]) => [lng, lat] as [number, number]), label: { name, lengthM, percentText: '0 %' } });
  const lines = [
    real('sol', 'Av. El Sol', 275.94, [[-12.228, -76.8622], [-12.228140902220517, -76.85966491699219]]),
    real('nar', 'Jirón Los Naranjos', 372.51, [[-12.228140902220517, -76.85966491699219], [-12.228943035637812, -76.8605500459671], [-12.227469834485348, -76.85891926288605]]),
    real('com', 'Jr. Comercio', 260.81, [[-12.2288, -76.8622], [-12.2288, -76.8598]]),
    real('pinos', 'Jr. Los Pinos', 260.81, [[-12.2296, -76.8622], [-12.2296, -76.8598]]),
    real('flores', 'Psje. Las Flores', 260.81, [[-12.2304, -76.8622], [-12.2304, -76.8598]]),
  ];

  it('every street of the service has its name at zoom 16, the diagonal one too', () => {
    const shown = shownAt(streetNameCollection(streetNamesOf(lines).lines).features, 16);
    expect(shown.find((text) => text.startsWith('JR. LOS NARANJOS'))).toBe('JR. LOS NARANJOS (373 m)');
    expect(shown.find((text) => text.startsWith('JR. COMERCIO'))).toBe('JR. COMERCIO');
    expect(shown).toHaveLength(5);
  });
});

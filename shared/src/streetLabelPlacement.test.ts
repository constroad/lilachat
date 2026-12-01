import { describe, expect, it } from 'vitest';
import type { WorkMapLine } from './workMap.js';
import { streetNameCollection } from './streetLabelPlacement.js';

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
});

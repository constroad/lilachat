import { describe, expect, it } from 'vitest';
import { locateIconFor, MY_LOCATION_DOT_PAINT, MY_LOCATION_HALO_PAINT, myLocationCollection } from './myLocationDot.js';

describe('myLocationCollection', () => {
  it('has no feature before the phone is located', () => {
    expect(myLocationCollection(null).features).toHaveLength(0);
  });

  it('places one point at the located spot, lng before lat', () => {
    const collection = myLocationCollection({ lat: -12.0464, lng: -77.0428 });
    expect(collection.features).toHaveLength(1);
    expect(collection.features[0]?.geometry.coordinates).toEqual([-77.0428, -12.0464]);
  });
});

/** Design ma02: a small blue dot of radius 4.5 with a white ring and a soft halo. */
describe('my location paints', () => {
  it('draws the dot blue, radius 4.5, with a white ring', () => {
    expect(MY_LOCATION_DOT_PAINT['circle-radius']).toBe(4.5);
    expect(MY_LOCATION_DOT_PAINT['circle-stroke-width']).toBe(1.8);
    expect(MY_LOCATION_DOT_PAINT['circle-color']).toMatch(/^hsl\(/);
    expect(MY_LOCATION_DOT_PAINT['circle-stroke-color']).toMatch(/^hsl\(/);
  });

  it('draws a soft halo: a denser core of 8 and a faint ring out to 18', () => {
    expect(MY_LOCATION_HALO_PAINT['circle-radius']).toBe(8);
    expect(MY_LOCATION_HALO_PAINT['circle-radius'] + MY_LOCATION_HALO_PAINT['circle-stroke-width']).toBe(18);
    expect(MY_LOCATION_HALO_PAINT['circle-stroke-opacity']).toBeLessThan(MY_LOCATION_HALO_PAINT['circle-opacity']);
  });
});

/** José 01/12: the locate button showed the crossed-out icon although the location was allowed. */
describe('locateIconFor', () => {
  it('shows the plain crosshair while the location is allowed or not asked yet', () => {
    expect(locateIconFor('granted')).toBe('crosshair');
    expect(locateIconFor('prompt')).toBe('crosshair');
    expect(locateIconFor('unknown')).toBe('crosshair');
  });

  it('crosses it out only once the person denied it or the device has none', () => {
    expect(locateIconFor('denied')).toBe('crossed');
    expect(locateIconFor('unavailable')).toBe('crossed');
  });
});

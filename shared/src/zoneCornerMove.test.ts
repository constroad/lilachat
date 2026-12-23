import { describe, expect, it } from 'vitest';
import { floorMapOf, floorPointAt, movedZoneCorner } from './zoneCornerMove.js';

/** A pinhole camera 1,4 m over the floor, tilted down: what the AR frame sees, in photo fractions. */
const camera = { height: 1.4, tilt: 0.9, focal: 1.1, cx: 0.5, cy: 0.45, aspect: 0.4621 };
function photoOf(point: { x: number; z: number }) {
  const [c, s] = [Math.cos(camera.tilt), Math.sin(camera.tilt)];
  // Camera axes: forward is +z tilted down by `tilt`; the floor sits `height` under it.
  const y = -camera.height;
  const depth = point.z * c - y * s;
  const up = point.z * s + y * c;
  return { x: camera.cx + (camera.focal * point.x) / depth, y: camera.cy - (camera.focal * up * camera.aspect) / depth };
}

const floor = [{ x: -0.4, z: 1.2 }, { x: 0.45, z: 1.15 }, { x: 0.5, z: 2.0 }, { x: -0.35, z: 2.1 }, { x: -0.6, z: 1.6 }];
const points = floor.map((p) => ({ x: p.x, y: -1.4, z: p.z }));
const corners = floor.map(photoOf);

describe('moving a corner on the zone photo (José 23/12: «cómo edito los puntos que ya había marcado»)', () => {
  it('maps a point of the photo to the floor through the AR’s own corners', () => {
    const map = floorMapOf(corners, points)!;
    const target = { x: 0.1, z: 1.7 };
    const at = floorPointAt(map, photoOf(target))!;
    expect(at.x).toBeCloseTo(target.x, 6);
    expect(at.z).toBeCloseTo(target.z, 6);
  });

  it('moves the corner on the floor where it was dragged on the photo, the others stay', () => {
    const map = floorMapOf(corners, points)!;
    const moved = movedZoneCorner({ map, points, corners }, 2, photoOf({ x: 0.6, z: 2.05 }))!;
    expect(moved.points[2]!.x).toBeCloseTo(0.6, 6);
    expect(moved.points[2]!.z).toBeCloseTo(2.05, 6);
    expect(moved.points[2]!.y).toBe(-1.4);
    expect(moved.points[0]).toEqual(points[0]);
    expect(moved.corners[2]).toEqual(photoOf({ x: 0.6, z: 2.05 }));
  });

  it('works with three corners too (an exact affine map)', () => {
    const three = points.slice(0, 3);
    const map = floorMapOf(corners.slice(0, 3), three)!;
    expect(floorPointAt(map, corners[1]!)!.x).toBeCloseTo(0.45, 6);
  });

  it('refuses a point beyond the horizon and corners that do not fix a map', () => {
    const map = floorMapOf(corners, points)!;
    expect(floorPointAt(map, { x: 0.5, y: -0.5 })).toBeNull();
    expect(floorMapOf(corners.slice(0, 2), points.slice(0, 2))).toBeNull();
    const line = [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }, { x: 0.3, y: 0.3 }];
    expect(floorMapOf(line, points.slice(0, 3))).toBeNull();
  });

  it('refuses a drag off the photo', () => {
    const map = floorMapOf(corners, points)!;
    expect(movedZoneCorner({ map, points, corners }, 0, { x: 1.2, y: 0.5 })).toBeNull();
  });
});

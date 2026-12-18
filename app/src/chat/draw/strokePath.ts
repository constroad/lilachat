import type { Point } from '@lilachat/shared';

export type BoxSize = { width: number; height: number };

/** An SVG path for a line whose points are fractions (0..1) of the box; one point draws a dot. */
export function strokePathOf(points: readonly Point[], size: BoxSize): string {
  const all = points.length === 1 ? [points[0]!, points[0]!] : points;
  return all.map((point, index) => `${index ? 'L' : 'M'}${(point.x * size.width).toFixed(1)} ${(point.y * size.height).toFixed(1)}`).join(' ');
}

/** A line's width (share of the shorter side) in the box's points: the same rule as `markupPlan`. */
export const strokeWidthOf = (width: number, size: BoxSize): number => width * Math.min(size.width, size.height);

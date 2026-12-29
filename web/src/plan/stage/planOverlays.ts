import type { PlanBox, PlanPoint } from '@lilachat/shared';

/**
 * What the viewer draws over the plan, in plan units sized for the current zoom (`perPixel`): the box of the
 * selected element and the measure (its points, its line and the distance on a label). Prototype `visor-cad`.
 */
export type MeasurePoint = { point: PlanPoint; snapped: boolean };

const SELECTION_PAD_PX = 6;
const DOT_PX = 5;
const SNAPPED_DOT_PX = 7;
const LABEL_FONT_PX = 14;
const LABEL_HEIGHT_PX = 24;
const LABEL_CHAR_PX = 8.4;
const LABEL_SIDE_PX = 16;
const LABEL_RADIUS_PX = 8;
/** The pulse around the first point plays this many times, never forever. */
const PULSES = 3;

const escapeText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The selected element's box, padded on screen. */
export function selectionMarkup(box: PlanBox | null, perPixel: number): string {
  if (!box) return '';
  const pad = SELECTION_PAD_PX * perPixel;
  const [x, y, w, h] = [box[0] - pad, box[1] - pad, box[2] - box[0] + 2 * pad, box[3] - box[1] + 2 * pad];
  return `<rect class="plan-selbox" x="${x}" y="${y}" width="${w}" height="${h}" rx="${pad}"/>`;
}

function dotMarkup(dot: MeasurePoint, perPixel: number, pulse: boolean): string {
  const [x, y] = dot.point;
  const radius = (dot.snapped ? SNAPPED_DOT_PX : DOT_PX) * perPixel;
  const ring = pulse ? `<circle class="plan-pulse" cx="${x}" cy="${y}" r="${SNAPPED_DOT_PX * perPixel}" style="animation-iteration-count:${PULSES}"/>` : '';
  return `<circle class="plan-dot" cx="${x}" cy="${y}" r="${radius}"/>${ring}`;
}

function lineMarkup(a: PlanPoint, b: PlanPoint, label: string, perPixel: number): string {
  const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const width = (label.length * LABEL_CHAR_PX + LABEL_SIDE_PX) * perPixel;
  const height = LABEL_HEIGHT_PX * perPixel;
  // Drawn at its screen size and scaled: Chrome clamps a font size, and one pixel is many plan units.
  const baseline = LABEL_FONT_PX * 0.36;
  return `<line class="plan-mline" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`
    + `<rect class="plan-mlabel" x="${mx - width / 2}" y="${my - height / 2}" width="${width}" height="${height}" rx="${LABEL_RADIUS_PX * perPixel}"/>`
    + `<text class="plan-mtext" transform="translate(${mx} ${my}) scale(${perPixel})" y="${baseline}" font-size="${LABEL_FONT_PX}" text-anchor="middle">${escapeText(label)}</text>`;
}

/** The measure so far: one point pulsing, or both with the line and its distance. */
export function measureMarkup(points: readonly MeasurePoint[], label: string, perPixel: number): string {
  if (!points.length) return '';
  const line = points.length === 2 ? lineMarkup(points[0]!.point, points[1]!.point, label, perPixel) : '';
  return line + points.map((dot) => dotMarkup(dot, perPixel, points.length === 1)).join('');
}

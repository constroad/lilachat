import { MOTION_MS, bezierAt, cssEasing, flightAt, textFlies } from '@lilachat/shared';

/**
 * One's own text flies from the field to its place, on the web as in the app
 * (CHAT-MOTION e). The field says what leaves and from where; the row that
 * arrives is already laid out, so a copy of its bubble flies over the bar (the
 * list would clip it) while the row waits unseen.
 */
type Place = { left: number; top: number };
type Launch = { text: string; from: Place; at: number };

/** A message that took longer than this to show up (a busy computer) just rises in. */
export const LAUNCH_CAP_MS = 1500;
/** The text inside the field and inside a bubble (`WritingField`: px-1.5 py-2.5; the bubble: px-3 pt-2). */
const FIELD_PAD = { x: 6, y: 10 } as const;
const BUBBLE_PAD = { x: 12, y: 8 } as const;
const STEPS = 20;

let pending: Launch | null = null;

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** On the send, before the field empties. */
export function launchText(field: HTMLElement | null, input: { text: string; quoting: boolean; withPhotos: boolean }): void {
  pending = null;
  if (!field || !textFlies({ ...input, reducedMotion: reducedMotion() })) return;
  const box = field.getBoundingClientRect();
  // So that the bubble's text starts exactly on the text of the field.
  pending = { text: input.text.trim(), from: { left: box.left + FIELD_PAD.x - BUBBLE_PAD.x, top: box.top + FIELD_PAD.y - BUBBLE_PAD.y }, at: performance.now() };
}

/** The row of mine that just arrived asks if it is the one that left; it can be asked once. */
export function claimLaunch(text: string | undefined): Launch | null {
  const launch = pending;
  if (!launch || launch.text !== text?.trim()) return null;
  pending = null;
  return performance.now() - launch.at <= LAUNCH_CAP_MS ? launch : null;
}

/**
 * The way from the field to the place, as even steps in time: it reaches its
 * column first and keeps climbing, which one CSS curve cannot say. PURE.
 */
export function flightSteps(from: Place, to: Place): { translate: string }[] {
  return Array.from({ length: STEPS + 1 }, (_, step) => {
    const ms = (step / STEPS) * MOTION_MS.sendFlight;
    const at = flightAt(from, to, { shift: bezierAt('standard', ms / MOTION_MS.sendShift), climb: bezierAt('standard', step / STEPS) }, 0);
    return { translate: `${at.left - to.left}px ${at.top - to.top}px` };
  });
}

/** A copy of the bubble over the bar, where the row is; it flies there and the row takes its place. */
export function flyTo(bubble: HTMLElement, layer: HTMLElement, from: Place): () => void {
  const to = bubble.getBoundingClientRect();
  const frame = layer.getBoundingClientRect();
  const copy = bubble.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-testid');
  for (const inner of copy.querySelectorAll('[data-testid],[id]')) {
    inner.removeAttribute('data-testid');
    inner.removeAttribute('id');
  }
  copy.setAttribute('aria-hidden', 'true');
  copy.dataset.vuelo = '';
  // Said: the row it copies is already waiting unseen.
  Object.assign(copy.style, { visibility: 'visible', position: 'absolute', zIndex: '15', margin: '0', pointerEvents: 'none', left: `${to.left - frame.left}px`, top: `${to.top - frame.top}px`, width: `${to.width}px`, maxWidth: 'none' });
  layer.append(copy);
  bubble.style.visibility = 'hidden';
  const flight = copy.animate(flightSteps(from, { left: to.left, top: to.top }), { duration: MOTION_MS.sendFlight, fill: 'both' });
  let landed = false;
  const land = () => {
    if (landed) return;
    landed = true;
    bubble.style.visibility = '';
    copy.remove();
  };
  flight.onfinish = land;
  flight.oncancel = land;
  return () => {
    flight.cancel();
    land();
  };
}

/** The messages above go up with the new one instead of jumping. */
export function glideUp(rows: HTMLElement, by: number): void {
  if (by <= 0 || reducedMotion()) return;
  rows.animate([{ translate: `0 ${by}px` }, { translate: '0 0' }], { duration: MOTION_MS.sendFlight, easing: cssEasing('standard') });
}

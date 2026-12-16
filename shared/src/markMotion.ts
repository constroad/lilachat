import { LOGO } from './marca.js';

/**
 * How the Obrix mark draws itself (José 15/12/2026, after Kasalia's sign-in):
 * the three plain blocks are traced one after the other, each one fills, and
 * the accent block appears last. While the app waits, a short pulse that
 * stops by itself (an endless animation never lets Maestro settle).
 *
 * One timeline, read by the web (CSS custom properties, `web/src/ui/ObrixMark.tsx`)
 * and the APK (Reanimated, `app/src/ui/ObrixMark.tsx`), so both move the same.
 */

/** Stroke width of the traced outline, in viewBox units (0.75 of the prototype's 32). */
export const MARK_STROKE = 24;

export type BlockOutline = { d: string; length: number };

/**
 * Each plain block's outline, inset by half the stroke so the finished
 * drawing is exactly the static logo. The length goes with it: react-native-svg
 * has no `pathLength`, and the dash animation needs it.
 */
export function blockOutlines(): BlockOutline[] {
  const inset = MARK_STROKE / 2;
  const side = LOGO.block - MARK_STROKE;
  return LOGO.blocks.map(([x, y]) => {
    const left = x + inset;
    const top = y + inset;
    return { d: `M${left} ${top} H${left + side} V${top + side} H${left} Z`, length: 4 * side };
  });
}

const MOTION = {
  drawStartMs: 120,
  drawMs: 520,
  staggerMs: 90,
  fillAfterMs: 360,
  fillMs: 220,
  accentMs: 320,
  accentFromScale: 0.9,
  pulseMs: 1200,
  pulseCycles: 3,
  pulseMinOpacity: 0.55,
  splashMorphMs: 420,
} as const;

export type BlockMotion = { drawDelay: number; drawMs: number; fillDelay: number; fillMs: number };
export type MarkTimeline = {
  blocks: BlockMotion[];
  accent: { delay: number; ms: number; fromScale: number };
  /** The waiting pulse, after the drawing: finite, never `withRepeat(-1)`. */
  pulse: { delay: number; ms: number; cycles: number; minOpacity: number };
  /** When the logo is complete. */
  drawnMs: number;
};

export function markTimeline(options: { reducedMotion: boolean }): MarkTimeline {
  if (options.reducedMotion) {
    return {
      blocks: LOGO.blocks.map(() => ({ drawDelay: 0, drawMs: 0, fillDelay: 0, fillMs: 0 })),
      accent: { delay: 0, ms: 0, fromScale: 1 },
      pulse: { delay: 0, ms: 0, cycles: 0, minOpacity: 1 },
      drawnMs: 0,
    };
  }
  const blocks = LOGO.blocks.map((_, index) => {
    const drawDelay = MOTION.drawStartMs + index * MOTION.staggerMs;
    return { drawDelay, drawMs: MOTION.drawMs, fillDelay: drawDelay + MOTION.fillAfterMs, fillMs: MOTION.fillMs };
  });
  const accentDelay = Math.max(...blocks.map((block) => Math.max(block.drawDelay + block.drawMs, block.fillDelay + block.fillMs)));
  const drawnMs = accentDelay + MOTION.accentMs;
  return {
    blocks,
    accent: { delay: accentDelay, ms: MOTION.accentMs, fromScale: MOTION.accentFromScale },
    pulse: { delay: drawnMs, ms: MOTION.pulseMs, cycles: MOTION.pulseCycles, minOpacity: MOTION.pulseMinOpacity },
    drawnMs,
  };
}

/**
 * The APK's start: Android's splash shows the icon in a circle; the first JS
 * frame shows that same circle and rounds it into the tile, so the static
 * icon becomes the animated one without a jump.
 */
export function splashMorph(options: { reducedMotion: boolean }): { fromRadius: number; toRadius: number; ms: number } {
  return { fromRadius: LOGO.viewBox / 2, toRadius: LOGO.tileRadius, ms: options.reducedMotion ? 0 : MOTION.splashMorphMs };
}

/**
 * The header mark draws itself once per page load or app start (José 15/12/2026: he reloaded
 * and saw no animation), never again on that run: a header that mounts again
 * (another tab, a space switch) shows the finished logo.
 */
let openingDrawClaimed = false;

export function claimOpeningDraw(): boolean {
  if (openingDrawClaimed) return false;
  openingDrawClaimed = true;
  return true;
}

export function resetOpeningDrawForTests(): void {
  openingDrawClaimed = false;
}

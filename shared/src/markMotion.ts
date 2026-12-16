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
 * What the mark does on the way in (José 16/12/2026, prototype `out_o9/v9`): it answers the person
 * instead of a spinner. Blocks go in the logo's order with the accent last: 0 top left, 1 top right,
 * 2 bottom left, 3 the accent.
 */
const FEEDBACK = {
  waveGapMs: 250,
  waveMs: 900,
  waveFromScale: 0.95,
  waveToScale: 1.5,
  waveOpacity: 0.8,
  hopMs: 300,
  hopScale: 1.45,
  busyMs: 800,
  /** Around the tile, clockwise. */
  busyDelays: [0, 100, 300, 200],
  busyMinScale: 0.55,
  busyMinOpacity: 0.5,
  /** A request ends long before this; if it never does, the blocks stop anyway. */
  busyMaxMs: 60_000,
  shakeMs: 340,
  shakeOffsets: [-7, 6, 0],
  pairMs: 420,
  pairFromX: 50,
  pairFromScale: 0.7,
  pairLinkDelayMs: 300,
  cellMs: 500,
  cellStaggerMs: 55,
  cellRise: 7,
} as const;

export type MarkWave = { delay: number; ms: number; fromScale: number; toScale: number; opacity: number };
export type MarkFeedback = {
  /** After the drawing, a few waves that go out of the tile and fade. */
  waves: MarkWave[];
  /** One block jumps when a digit is written. */
  hop: { ms: number; scale: number };
  /** The blocks take turns while a request is on its way. Stopped when it answers; capped if it does not. */
  busy: { ms: number; delays: readonly number[]; minScale: number; minOpacity: number; cycles: number };
  /** A wrong code. */
  shake: { ms: number; offsets: readonly number[] };
  /** The company's logo comes in beside the mark. */
  pair: { ms: number; fromX: number; fromScale: number; linkDelay: number };
  /** The right code: the cells rise one after the other. */
  cells: { ms: number; stagger: number; rise: number };
};

export function markFeedback(options: { reducedMotion: boolean }): MarkFeedback {
  const on = (ms: number) => (options.reducedMotion ? 0 : ms);
  const { drawnMs } = markTimeline(options);
  const wave = (index: number): MarkWave => ({
    delay: drawnMs + index * FEEDBACK.waveGapMs,
    ms: FEEDBACK.waveMs,
    fromScale: FEEDBACK.waveFromScale,
    toScale: FEEDBACK.waveToScale,
    opacity: FEEDBACK.waveOpacity,
  });
  return {
    waves: options.reducedMotion ? [] : [wave(0), wave(1)],
    hop: { ms: on(FEEDBACK.hopMs), scale: FEEDBACK.hopScale },
    busy: {
      ms: FEEDBACK.busyMs,
      delays: FEEDBACK.busyDelays,
      minScale: FEEDBACK.busyMinScale,
      minOpacity: FEEDBACK.busyMinOpacity,
      cycles: on(Math.floor(FEEDBACK.busyMaxMs / FEEDBACK.busyMs)),
    },
    shake: { ms: on(FEEDBACK.shakeMs), offsets: FEEDBACK.shakeOffsets },
    pair: { ms: on(FEEDBACK.pairMs), fromX: FEEDBACK.pairFromX, fromScale: FEEDBACK.pairFromScale, linkDelay: on(FEEDBACK.pairLinkDelayMs) },
    cells: { ms: on(FEEDBACK.cellMs), stagger: on(FEEDBACK.cellStaggerMs), rise: FEEDBACK.cellRise },
  };
}

/** The block that jumps for the digit just written; nothing when erasing. */
export function hopBlockOf(code: { before: number; digits: number }): number | null {
  if (code.digits === 0 || code.digits <= code.before) return null;
  return (code.digits - 1) % (LOGO.blocks.length + 1);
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

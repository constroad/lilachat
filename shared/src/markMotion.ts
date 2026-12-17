import { LOGO } from './marca.js';

/**
 * How the Obrix mark moves (José 17/12/2026: «si me vas a hacer esperar, muéstrame una animación»). Its two
 * pieces come in from opposite corners and fit. While the app waits they part, turn half a round and fit
 * again, the other way up and back. Always finite: an endless animation never lets Maestro settle.
 *
 * One timeline, read by the web (CSS, `web/src/ui/ObrixMark.tsx` and the page before its script,
 * `web/vite.config.ts`) and the APK (Reanimated, `app/src/ui/ObrixMark.tsx`), so both move the same.
 */

/** Which way each piece leaves the other. */
export const PIECE_SIDES = [-1, 1] as const;

const MOTION = {
  enterMs: 600,
  /** In viewBox units, like the rest of the distances. */
  enterFrom: 300,
  loopMs: 4000,
  /** One minute: a wait ends long before. */
  loopCycles: 15,
  /** How far they part: less on the tile, whose edge is near. */
  apartOnTile: 40,
  apartBare: 72,
  splashMorphMs: 420,
} as const;

/** One turn of the wait, as fractions of its time: the pieces apart (0 to 1) and the degrees turned. */
export const LOOP_STOPS = {
  apart: { at: [0, 0.06, 0.175, 0.325, 0.44, 0.56, 0.675, 0.825, 0.94, 1], value: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0] },
  turn: { at: [0, 0.11, 0.39, 0.61, 0.89, 1], value: [0, 0, 180, 180, 360, 360] },
} as const;

export type MarkTimeline = {
  enter: { ms: number; from: number };
  /** The wait, after they fit. */
  loop: { delay: number; ms: number; cycles: number; apartOnTile: number; apartBare: number };
  /** When the logo is complete. */
  drawnMs: number;
};

export function markTimeline(options: { reducedMotion: boolean }): MarkTimeline {
  const on = (value: number) => (options.reducedMotion ? 0 : value);
  return {
    enter: { ms: on(MOTION.enterMs), from: on(MOTION.enterFrom) },
    loop: { delay: on(MOTION.enterMs), ms: MOTION.loopMs, cycles: on(MOTION.loopCycles), apartOnTile: MOTION.apartOnTile, apartBare: MOTION.apartBare },
    drawnMs: on(MOTION.enterMs),
  };
}

const percent = (fraction: number) => `${Number((fraction * 100).toFixed(2))}%`;
const frames = (stops: { at: readonly number[]; value: readonly number[] }, draw: (value: number) => string) =>
  stops.at.map((at, index) => `${percent(at)}{transform:${draw(stops.value[index] ?? 0)}}`).join('');

/**
 * The web's keyframes, written from the numbers above. They go in the page itself, before any script or
 * stylesheet. `--s` is the piece's side (-1 or 1); `--apart`, how far it goes, in px of the viewBox.
 */
export function markKeyframes(): string {
  return [
    `@keyframes obrix-enter{from{opacity:0;transform:translate(calc(var(--s)*${MOTION.enterFrom}px),calc(var(--s)*${MOTION.enterFrom}px))}to{opacity:1;transform:none}}`,
    `@keyframes obrix-part{${frames(LOOP_STOPS.apart, (value) => (value ? 'translate(calc(var(--s)*var(--apart)),calc(var(--s)*var(--apart)))' : 'none'))}}`,
    `@keyframes obrix-turn{${frames(LOOP_STOPS.turn, (value) => `rotate(${value}deg)`)}}`,
  ].join('');
}

/** The CSS `animation` of each part. `startedMs`: how long ago it began (the page drew it before React came). */
export function markAnimations(timeline: MarkTimeline, options: { enters: boolean; waits: boolean; startedMs?: number }): { piece: string; turn: string } {
  const { enter, loop } = timeline;
  const started = options.startedMs ?? 0;
  const enters = options.enters && enter.ms > 0;
  const waits = options.waits && loop.cycles > 0;
  const delay = (enters ? loop.delay : 0) - started;
  return {
    piece: [enters ? `obrix-enter ${enter.ms}ms cubic-bezier(.2,.9,.25,1.1) ${-started}ms both` : '', waits ? `obrix-part ${loop.ms}ms ease-in-out ${delay}ms ${loop.cycles}` : ''].filter(Boolean).join(','),
    turn: waits ? `obrix-turn ${loop.ms}ms ease-in-out ${delay}ms ${loop.cycles}` : '',
  };
}

/**
 * The page's first picture, inside its HTML: the mark moving while the script is still on its way (José
 * 17/12: the PWA showed it still for almost two seconds). `BootSplash` draws the same and goes on from there.
 */
export const BOOT_MARK_PX = 96;

export function bootMark(backgrounds: { light: string; dark: string }): { css: string; html: string } {
  const timeline = markTimeline({ reducedMotion: false });
  const moves = markAnimations(timeline, { enters: true, waits: true });
  const { claro, oscuro } = LOGO.bare;
  const css = [
    markKeyframes(),
    `.obrix-boot{min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:${backgrounds.light};--p:${claro.piece};--a:${claro.accent};--apart:${timeline.loop.apartBare}px}`,
    `.dark .obrix-boot{background:${backgrounds.dark};--p:${oscuro.piece};--a:${oscuro.accent}}`,
    `.obrix-boot svg{overflow:visible}.obrix-boot g{transform-origin:center;animation:${moves.turn}}.obrix-boot path{animation:${moves.piece}}`,
    '@media(prefers-reduced-motion:reduce){.obrix-boot *{animation:none!important}}',
  ].join('');
  const piece = (index: 0 | 1, color: string) => `<path d="${LOGO.pieces[index]}" fill="var(${color})" style="--s:${PIECE_SIDES[index]}"/>`;
  const html = `<div class="obrix-boot" role="status" aria-label="Cargando Obrix"><svg width="${BOOT_MARK_PX}" height="${BOOT_MARK_PX}" viewBox="0 0 ${LOGO.viewBox} ${LOGO.viewBox}" aria-hidden="true"><g>${piece(0, '--p')}${piece(1, '--a')}</g></svg></div>`;
  return { css, html };
}

/**
 * What the mark does on the way in (José 16/12/2026, prototype `out_o9/v9`): it answers the person
 * instead of a spinner. While a request is on its way, its pieces do the wait above.
 */
const FEEDBACK = {
  waveGapMs: 250,
  waveMs: 900,
  waveFromScale: 0.95,
  waveToScale: 1.5,
  waveOpacity: 0.8,
  hopMs: 300,
  hopScale: 1.16,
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
  /** One piece jumps when a digit is written. */
  hop: { ms: number; scale: number };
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
    shake: { ms: on(FEEDBACK.shakeMs), offsets: FEEDBACK.shakeOffsets },
    pair: { ms: on(FEEDBACK.pairMs), fromX: FEEDBACK.pairFromX, fromScale: FEEDBACK.pairFromScale, linkDelay: on(FEEDBACK.pairLinkDelayMs) },
    cells: { ms: on(FEEDBACK.cellMs), stagger: on(FEEDBACK.cellStaggerMs), rise: FEEDBACK.cellRise },
  };
}

/** The piece that jumps for the digit just written, one and the other; nothing when erasing. */
export function hopPieceOf(code: { before: number; digits: number }): number | null {
  if (code.digits === 0 || code.digits <= code.before) return null;
  return (code.digits - 1) % LOGO.pieces.length;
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

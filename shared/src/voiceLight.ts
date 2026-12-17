/**
 * The light that rises from the bottom while somebody records or talks (José 17/12, approved prototype «Hablar con
 * Lila»): its height and strength follow the voice, and silence leaves it low. PURE: the same curves move the app (each
 * function is a Reanimated worklet) and the web. Colours never live here: the light is the `badge` token.
 */
/** The recorder's level (dB, 0 the top) that already looks like silence, and the one that fills the light. */
const QUIET_DB = -50;
const LOUD_DB = -12;
/** Of the way left, what a frame of 60 per second covers: up at once with the voice, down slowly. */
const RISE = 0.28;
const FALL = 0.07;
/** The light comes and goes. */
const APPEAR = 0.08;
const FRAME_MS = 1000 / 60;
/** A tab that comes back, or a frame lost: never a jump of seconds. */
const LONGEST_STEP_MS = 100;
/** «Reduce motion»: a still light, as if of a soft voice. */
const STILL_LEVEL = 0.35;
/** The live wave keeps this many bars, one each time the level is read. */
export const LIVE_BARS = 45;
export const LEVEL_EVERY_MS = 100;

export type LightLayer = 'wide' | 'core';
/** `height`: of the conversation. `rise`: how tall the layer is drawn at rest and what a full voice adds. */
export const LIGHT_LAYERS: Record<LightLayer, { height: number; rise: readonly [number, number]; stops: readonly (readonly [number, number])[]; radius: number }> = {
  wide: { height: 0.62, rise: [0.34, 0.66], stops: [[0, 0.85], [0.42, 0.38], [0.72, 0]], radius: 0.6 },
  core: { height: 0.38, rise: [0.4, 0.6], stops: [[0, 0.75], [0.7, 0]], radius: 0.45 },
};
/** The light is wider than the screen: its sides never show. */
export const LIGHT_OVERFLOW = 0.35;

export function voiceLevelOf(db: number): number {
  'worklet';
  if (!Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db - QUIET_DB) / (LOUD_DB - QUIET_DB)));
}

function closer(from: number, to: number, share: number, elapsedMs: number): number {
  'worklet';
  const frames = Math.min(LONGEST_STEP_MS, Math.max(0, elapsedMs)) / FRAME_MS;
  return from + (to - from) * (1 - Math.pow(1 - share, frames));
}

export type LightState = { level: number; shown: number };
/** The next frame, the same on a screen of 60 or of 120. `voice`: the level read last, 0 to 1. */
export function nextLight(now: LightState, voice: number, on: boolean, elapsedMs: number, reducedMotion = false): LightState {
  'worklet';
  if (reducedMotion) return { level: on ? STILL_LEVEL : 0, shown: on ? 1 : 0 };
  const target = on ? voice : 0;
  return { level: closer(now.level, target, target > now.level ? RISE : FALL, elapsedMs), shown: closer(now.shown, on ? 1 : 0, APPEAR, elapsedMs) };
}

/** Only opacity and scale, from the bottom edge. */
export function lightLayerAt(layer: LightLayer, { level, shown }: LightState): { opacity: number; scaleX: number; scaleY: number } {
  'worklet';
  const [low, more] = LIGHT_LAYERS[layer].rise;
  return { opacity: shown * (0.42 + level * 0.58), scaleX: 1 + level * 0.12, scaleY: (low + level * more) * shown + 0.05 };
}

/** The halo behind «send» beats with the voice. */
export function haloScale(level: number): number {
  'worklet';
  return 1 + level * 0.75;
}

/** A bar of the live wave, of its full height: never gone, so silence is drawn too. */
export function liveBarScale(level: number): number {
  'worklet';
  return 0.1 + Math.min(1, Math.max(0, level)) * 0.9;
}

/** The newest bar enters on the right. */
export const pushLevel = (bars: readonly number[], level: number): number[] => [...bars, level].slice(-LIVE_BARS);

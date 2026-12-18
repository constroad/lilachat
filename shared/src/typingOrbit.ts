import { PENDING_GIVE_UP_MS } from './botCommands.js';

/**
 * «Está escribiendo» as Claude Code draws it (José 17/12, CHAT-MOTION e, measured frame by frame at 76 fps on his
 * recording; first written for Lumi in `agentes` c592058): one dot that shows 200 ms after, opens into three in 200 ms,
 * and the three turn as a ring seen from the side, each taking the next one's place every 590 ms, slow-fast-slow, the
 * one in front larger. PURE: the APK runs `dotAt` on the UI thread (worklets), the web plays `orbitFrames`. In dp/ms.
 */
export const ORBIT = {
  /** One step of the ring: each dot takes the next one's place. */
  step: 590,
  radius: 7.5,
  /** The dot at rest; in front it grows to ~3.8 dp and behind it shrinks to ~2.3. */
  dot: 3,
  /** The single dot shows this long after it starts. */
  in: 200,
  /** …and opens into three in this. */
  split: 200,
  /** The word fades in and rises this long… */
  word: 200,
  /** …starting this long after the dot. */
  wordDelay: 300,
  /** Another word: the old one leaves in this, the new one comes in that; the dots never restart. */
  wordOut: 70,
  wordIn: 130,
  /** dp the word rises as it comes. */
  rise: 4,
} as const;

/** How much the ring tips while it makes each step; with two turns it is back where it began. */
const TIPS = [0.15, 0.5, 0, 0, -0.4, 0] as const;
const SAMPLES = 10;
const THIRD = (Math.PI * 2) / 3;

/** One full dance (six steps). */
export const ORBIT_MS = ORBIT.step * TIPS.length;
/** Never endless (CHAT-MOTION §3): it turns at most as long as an app may take, then rests. */
export const ORBIT_TURNS = Math.floor(PENDING_GIVE_UP_MS / ORBIT_MS);
export const ORBIT_TOTAL_MS = ORBIT.in + ORBIT.split + ORBIT_MS * ORBIT_TURNS;

export type OrbitPoint = { x: number; y: number; scale: number };
export type DotLook = OrbitPoint & { opacity: number };

function eased(t: number): number {
  'worklet';
  return (1 - Math.cos(Math.PI * t)) / 2;
}

/** Where one of the three is after `progress` steps. */
export function orbitAt(dot: number, progress: number): OrbitPoint {
  'worklet';
  const step = Math.floor(progress);
  const part = progress - step;
  const turn = THIRD / 2 + THIRD * (dot + step + eased(part));
  const front = Math.cos(turn);
  // The tip grows and goes within the step, so one step joins the next without a jump.
  const tip = (TIPS[step % TIPS.length] ?? 0) * Math.sin(Math.PI * part);
  return { x: ORBIT.radius * Math.sin(turn), y: ORBIT.radius * front * tip, scale: 1 + 0.25 * front };
}

/** One dot `elapsed` ms after the row came: hidden, one in the middle, opening, turning, at rest after the cap. */
export function dotAt(dot: number, elapsed: number): DotLook {
  'worklet';
  if (elapsed < ORBIT.in) return { x: 0, y: 0, scale: 1, opacity: 0 };
  const opening = elapsed - ORBIT.in;
  if (opening < ORBIT.split) {
    const rest = orbitAt(dot, 0);
    const share = eased(opening / ORBIT.split);
    return { x: rest.x * share, y: rest.y * share, scale: 1 + (rest.scale - 1) * share, opacity: 1 };
  }
  const turning = Math.min(opening - ORBIT.split, ORBIT_MS * ORBIT_TURNS);
  return { ...orbitAt(dot, turning / ORBIT.step), opacity: 1 };
}

/** The word beside the dots, `elapsed` ms after the row came. */
export function typingWordAt(elapsed: number): { opacity: number; riseDp: number } {
  'worklet';
  const share = Math.max(0, Math.min(1, (elapsed - ORBIT.in - ORBIT.wordDelay) / ORBIT.word));
  const shown = 1 - (1 - share) * (1 - share);
  return { opacity: elapsed < ORBIT.in + ORBIT.wordDelay ? 0 : shown, riseDp: ORBIT.rise * (1 - shown) };
}

/** The whole dance of one dot, for the web's `Element.animate` (a CSS transform per keyframe). */
export function orbitFrames(dot: number): { transform: string }[] {
  return Array.from({ length: TIPS.length * SAMPLES + 1 }, (_, sample) => {
    const { x, y, scale } = orbitAt(dot, sample / SAMPLES);
    return { transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(3)})` };
  });
}

/** People writing, shown by their faces at the end of the conversation: at most three (a group). */
export const TYPING_FACES_MAX = 3;
export const typingFaces = (ids: readonly string[]): string[] => ids.slice(0, TYPING_FACES_MAX);

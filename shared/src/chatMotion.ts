/**
 * How the chat moves (José 15/12, `specs/CHAT-MOTION.spec.md`): the timings
 * and curves measured frame by frame in his video of Claude Code's Android app,
 * and the small decisions every screen shares. PURE and dependency free: the
 * APK runs these functions on the UI thread (each is a Reanimated worklet) and
 * the web turns the same numbers into CSS.
 *
 * The behaviour is copied, not the brand: colours never live here.
 */

/** Durations (ms) measured in the reference video at 60 fps (§2 of the spec). */
export const MOTION_MS = {
  /** List → chat: the list fades out and the chat fades in while its content rises. */
  screenEnter: 280,
  /** Chat → list once the back gesture is released. */
  screenExit: 180,
  /** A popover (attach menu) goes away fast, before the sheet it opened comes up. */
  popoverOut: 60,
  /** A bottom sheet comes up… */
  sheetIn: 240,
  /** …and goes down faster than it came. */
  sheetOut: 120,
  /** A staged thumbnail grows into the composer. */
  thumbIn: 160,
  /** A removed thumbnail shrinks away before the strip closes the gap. */
  thumbOut: 140,
  /** The composer (or any box) changes height, never in one frame. */
  resize: 180,
  /** The real picture replaces its blurred placeholder. */
  imageFade: 240,
  /** A new message joins the end of the conversation. */
  messageIn: 220,
  /** The typing line comes and goes. */
  typingFade: 160,
  /** One's own text leaves the composer and flies to its place as a bubble (second video, §2-bis). */
  sendFlight: 240,
  /** A staged picture flies from its thumbnail to its place in the conversation. */
  attachFlight: 320,
} as const;

export type MotionName = keyof typeof MOTION_MS;

/** Easing control points, in the order CSS writes them. */
export const MOTION_CURVES = {
  /** Things arriving: most of the way in the first third (Material «emphasized decelerate»). */
  decelerate: [0.05, 0.7, 0.1, 1],
  /** Things leaving: slow start, gone at full speed (Material «emphasized accelerate»). */
  accelerate: [0.3, 0, 0.8, 0.15],
  /** Things changing in place (a height, a progress bar). */
  standard: [0.2, 0, 0, 1],
} as const;

export type CurveName = keyof typeof MOTION_CURVES;

/** Which curve each motion uses: what arrives decelerates, what leaves accelerates. */
export const MOTION_CURVE: Record<MotionName, CurveName> = {
  screenEnter: 'decelerate',
  screenExit: 'decelerate',
  popoverOut: 'accelerate',
  sheetIn: 'decelerate',
  sheetOut: 'accelerate',
  thumbIn: 'decelerate',
  thumbOut: 'accelerate',
  resize: 'standard',
  imageFade: 'standard',
  messageIn: 'decelerate',
  typingFade: 'standard',
  sendFlight: 'decelerate',
  attachFlight: 'decelerate',
};

/** How far (dp) things rise as they arrive: the chat's content, a new message. */
export const RISE_DP = { screen: 12, message: 8 } as const;
/** A thumbnail grows from this scale; a removed one shrinks to it. */
export const THUMB_FROM_SCALE = 0.6;
/** Thumbnails that arrive together come in this far apart (ms), and no more than this many are staggered. */
export const THUMB_STAGGER_MS = 30;
export const THUMB_STAGGER_MAX = 4;

/** The duration to use: none at all when the phone asks for reduced motion. */
export function motionDuration(name: MotionName, reducedMotion: boolean): number {
  'worklet';
  return reducedMotion ? 0 : MOTION_MS[name];
}

/** `cubic-bezier(…)` for CSS. */
export function cssEasing(curve: CurveName): string {
  const [x1, y1, x2, y2] = MOTION_CURVES[curve];
  return `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
}

/** `"280ms cubic-bezier(…)"`, the tail of a CSS `transition`/`animation`. */
export function cssMotion(name: MotionName): string {
  return `${MOTION_MS[name]}ms ${cssEasing(MOTION_CURVE[name])}`;
}

/** The bezier curve evaluated at time `t` (0..1): what the curve has covered. For tests and JS-driven frames. */
export function bezierAt(curve: CurveName, t: number): number {
  'worklet';
  const [x1, y1, x2, y2] = MOTION_CURVES[curve];
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const coord = (a: number, b: number, s: number) => 3 * a * s * (1 - s) * (1 - s) + 3 * b * s * s * (1 - s) + s * s * s;
  // Find s with x(s) = t by bisection: monotonic in x, 30 steps is far below a pixel.
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (coord(x1, x2, mid) < t) lo = mid;
    else hi = mid;
  }
  return coord(y1, y2, (lo + hi) / 2);
}

function clamp01(value: number): number {
  'worklet';
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function ramp(progress: number, from: number, to: number): number {
  'worklet';
  return clamp01((progress - from) / (to - from));
}

/* ── b) The chat header folds as the conversation scrolls ───────────────── */

/**
 * The chat's header carries a second line (members, «en línea», the client)
 * that folds away as the conversation is scrolled back into its history, like
 * the large title of Claude's list: tied to the finger, ≈40 dp of scroll
 * (measured), never a jump. The conversation is inverted: `distanceFromEnd`
 * is how far it is from the newest message.
 */
export const HEADER_FOLD_DP = 40;

export function headerFoldProgress(distanceFromEnd: number): number {
  'worklet';
  return clamp01(distanceFromEnd / HEADER_FOLD_DP);
}

/** The header's look at a fold progress: nothing changes height, the bar keeps its size. */
export function headerFoldLook(progress: number): { subtitleOpacity: number; subtitleShiftDp: number; titleScale: number; dividerOpacity: number } {
  'worklet';
  const p = clamp01(progress);
  return {
    subtitleOpacity: 1 - ramp(p, 0, 0.6),
    subtitleShiftDp: -6 * p,
    titleScale: 1 - 0.06 * p,
    dividerOpacity: ramp(p, 0.5, 1),
  };
}

/* ── c) Thumbnails in the composer ─────────────────────────────────────── */

/** The delay of each thumbnail that arrives in one pick; the ones already there do not move. */
export function thumbEnterDelay(indexInPick: number): number {
  'worklet';
  if (!Number.isFinite(indexInPick) || indexInPick <= 0) return 0;
  return Math.min(indexInPick, THUMB_STAGGER_MAX) * THUMB_STAGGER_MS;
}

/** Which of `next` are new compared with `before` (by key), in order: they and only they animate in. */
export function arrivedKeys(before: readonly string[], next: readonly string[]): string[] {
  const seen = new Set(before);
  return next.filter((key) => !seen.has(key));
}

/* ── d) Upload: progress, blurred then sharp, retry ────────────────────── */

export type UploadVisual = {
  /** Blur radius (dp) of the local picture under the ring. */
  blurDp: number;
  /** The ring is drawn (sending or failed). */
  ring: boolean;
  /** «Reintentar» is shown and tappable. */
  retry: boolean;
  /** Dim over the picture (0..1) so the white ring reads on a bright photo. */
  scrim: number;
};

/** The most a picture is blurred while it uploads: it is still recognisable. */
export const UPLOAD_BLUR_DP = 6;

/**
 * What the picture looks like while it goes: blurred and dim as it starts,
 * sharper as it climbs, sharp and plain once sent. A failure keeps it dim
 * with «Reintentar» in view, never a picture that looks sent.
 */
export function uploadVisual(state: 'sending' | 'failed' | 'sent', ratio: number): UploadVisual {
  'worklet';
  if (state === 'sent') return { blurDp: 0, ring: false, retry: false, scrim: 0 };
  if (state === 'failed') return { blurDp: UPLOAD_BLUR_DP, ring: true, retry: true, scrim: 0.45 };
  const r = clamp01(ratio);
  return { blurDp: UPLOAD_BLUR_DP * (1 - r), ring: true, retry: false, scrim: 0.45 - 0.2 * r };
}

/* ── e) New messages and the typing line ───────────────────────────────── */

/** More than this many rows at once (a catch-up, a page of history) arrive without motion. */
export const MESSAGE_IN_MAX_BATCH = 3;

/**
 * Whether the rows that just arrived rise in: only live ones, few, while the
 * person is at the end of the conversation; never on opening the chat, never
 * a page of history, never with reduced motion.
 */
export function shouldAnimateArrival(input: { opening: boolean; atEnd: boolean; arrived: number; reducedMotion: boolean }): boolean {
  if (input.opening || input.reducedMotion || !input.atEnd) return false;
  return input.arrived > 0 && input.arrived <= MESSAGE_IN_MAX_BATCH;
}

/** Where a new message comes from: one's own from the composer (below), someone else's from its side. */
export function messageEnterFrom(own: boolean): { riseDp: number; shiftXDp: number } {
  'worklet';
  return own ? { riseDp: RISE_DP.message, shiftXDp: 0 } : { riseDp: RISE_DP.message, shiftXDp: -6 };
}

/* ── e') Sending: the message flies from the composer to its place ─────── */

export type FlightRect = { x: number; y: number; width: number; height: number };

/**
 * Where a just-sent bubble (or picture) starts, as an offset and scale from its
 * place in the conversation: it is drawn where the text or thumbnail was in the
 * composer and animated to zero. Measured in window coordinates. Without both
 * rectangles (not measured yet, or off screen) it does not fly: `null`.
 */
export function flightFrom(source: FlightRect | null, target: FlightRect | null): { dx: number; dy: number; scale: number } | null {
  'worklet';
  if (!source || !target || target.width <= 0 || source.width <= 0) return null;
  const dx = source.x + source.width / 2 - (target.x + target.width / 2);
  const dy = source.y + source.height / 2 - (target.y + target.height / 2);
  // Further than a screen is a stale measure (the list moved): it just rises in.
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.abs(dy) > FLIGHT_MAX_DP) return null;
  const scale = Math.min(1, Math.max(0.3, source.width / target.width));
  return { dx, dy, scale };
}

/** A flight longer than this (dp) is a stale measure. */
export const FLIGHT_MAX_DP = 900;

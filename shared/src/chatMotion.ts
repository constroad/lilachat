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
  /** A chat coming into the tablet's panel (on the phone the system's own stack transition plays). */
  screenEnter: 300,
  /** Chat → list once the back gesture is released. */
  screenExit: 200,
  /** A popover (attach menu) goes away fast, before the sheet it opened comes up. */
  popoverOut: 60,
  /** A bottom sheet comes up… */
  sheetIn: 240,
  /** …and goes down faster than it came. */
  sheetOut: 120,
  /** A staged thumbnail grows into the composer. */
  thumbIn: 240,
  /** A removed thumbnail shrinks away before the strip closes the gap. */
  thumbOut: 180,
  /** The composer (or any box) changes height, never in one frame. */
  resize: 240,
  /** The real picture replaces its blurred placeholder. */
  imageFade: 240,
  /** A new message joins the end of the conversation. */
  messageIn: 320,
  /** The typing line comes and goes. */
  typingFade: 160,
  /** One's own text leaves the composer and flies to its place as a bubble (second video, §2-bis). */
  sendFlight: 320,
  /** …and it is already in its column by here, still climbing. */
  sendShift: 200,
  /** A picture that was uploading becomes full once sent. */
  pictureSettle: 260,
  /** The band's count rolls to its new number, and its check comes in. */
  liveMark: 240,
  /** «Ponme al día» folds up and leaves (José 18/12, prototype): over the list, never moving it. */
  catchUpFold: 180,
} as const;

export type MotionName = keyof typeof MOTION_MS;

/** Easing control points, in the order CSS writes them. */
export const MOTION_CURVES = {
  /**
   * Things arriving. Until 16/12 it was Material's «emphasized decelerate», which spends 62 % of
   * the way in the first 24 ms: over a few dp nobody saw it move (José, on 0.1.195).
   */
  decelerate: [0.22, 0.61, 0.36, 1],
  /** Things leaving: slow start, gone at full speed (Material «emphasized accelerate»). */
  accelerate: [0.3, 0, 0.8, 0.15],
  /** Things changing in place, and one's own message climbing: slow, fast, slow (read frame by frame, §2-bis). */
  standard: [0.4, 0, 0.2, 1],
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
  sendFlight: 'standard',
  sendShift: 'standard',
  pictureSettle: 'decelerate',
  liveMark: 'decelerate',
  catchUpFold: 'accelerate',
};

/** How far (dp) a message rises as it arrives: someone else's, and one's own that did not fly (a photo). */
export const RISE_DP = { message: 18, own: 36 } as const;
/** How far (dp) a chat comes from the right into the tablet's panel. */
export const SCREEN_SHIFT_DP = 36;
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

/** How far (dp) the name comes down to the middle of the bar once its second line is gone. */
export const TITLE_DROP_DP = 8;

/**
 * The header's look at a fold progress: the bar keeps its size, so the list
 * never moves; the second line goes, the name takes the middle of the bar and
 * the picture shrinks beside it.
 */
export function headerFoldLook(progress: number): { subtitleOpacity: number; subtitleShiftDp: number; titleScale: number; titleShiftDp: number; pictureScale: number; dividerOpacity: number } {
  'worklet';
  const p = clamp01(progress);
  return {
    subtitleOpacity: 1 - ramp(p, 0, 0.6),
    subtitleShiftDp: -8 * p,
    titleScale: 1 - 0.06 * p,
    titleShiftDp: TITLE_DROP_DP * p,
    pictureScale: 1 - 0.2 * p,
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

/* ── d) Upload: dim while it goes, full once sent, retry ───────────────── */

export type UploadVisual = {
  /** Opacity of the picture itself under the ring. */
  opacity: number;
  /** Its size inside the bubble: a little smaller until it is sent. */
  scale: number;
  /** The ring is drawn (sending or failed). */
  ring: boolean;
  /** «Reintentar» is shown and tappable. */
  retry: boolean;
};

/** A picture on its way is half there (second video, §2-bis #9). */
export const UPLOAD_OPACITY = 0.5;
export const UPLOAD_SCALE = 0.92;

/**
 * What a picture looks like while it goes: half transparent and a little
 * smaller, clearer as it climbs, full and in its size once sent. A failure
 * keeps it dim with «Reintentar» in view, never a picture that looks sent.
 */
export function uploadVisual(state: 'sending' | 'failed' | 'sent', ratio: number): UploadVisual {
  'worklet';
  if (state === 'sent') return { opacity: 1, scale: 1, ring: false, retry: false };
  if (state === 'failed') return { opacity: UPLOAD_OPACITY, scale: UPLOAD_SCALE, ring: true, retry: true };
  return { opacity: UPLOAD_OPACITY + 0.25 * clamp01(ratio), scale: UPLOAD_SCALE, ring: true, retry: false };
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
  return own ? { riseDp: RISE_DP.own, shiftXDp: 0 } : { riseDp: RISE_DP.message, shiftXDp: -14 };
}

/* ── e') Sending: the text becomes a bubble where it was and climbs ────── */

/** The composer's text box, in the frame of the writing bar (dp, from its top left). */
export type FieldRect = { x: number; y: number; width: number; height: number };

/** More than this many characters, or lines, do not fly: they rise in like any other row. */
export const FLIGHT_MAX_CHARS = 280;
export const FLIGHT_MAX_LINES = 6;

/**
 * Whether a sent text flies. Only a plain text: one with a link, a quote or a
 * photo lands as something else than the bubble that flew, and the swap shows.
 */
export function textFlies(input: { text: string; quoting: boolean; withPhotos: boolean; reducedMotion: boolean }): boolean {
  const text = input.text.trim();
  if (!text || input.quoting || input.withPhotos || input.reducedMotion) return false;
  if (text.length > FLIGHT_MAX_CHARS || text.split('\n').length > FLIGHT_MAX_LINES) return false;
  return !/https?:\/\/|www\./i.test(text);
}

/**
 * Where the flying bubble starts, so that its text lies exactly on the text
 * that was in the field. Both ends are said in the writing bar's frame (the
 * list ends on its top edge), which the keyboard and the emoji panel lift
 * whole: nothing has to be measured on the window.
 */
export function flightStart(input: { field: FieldRect; fieldPadTop: number; bubblePadX: number; bubblePadTop: number }): { left: number; top: number } {
  return { left: input.field.x - input.bubblePadX, top: input.field.y + input.fieldPadTop - input.bubblePadTop };
}

/** Where it ends: against the list's right margin, just over the bar (whose top is 0 in this frame). */
export function flightEnd(input: { frameWidth: number; bubbleWidth: number; bubbleHeight: number; gap: number }): { left: number; top: number } {
  'worklet';
  return { left: input.frameWidth - input.bubbleWidth, top: -input.gap - input.bubbleHeight };
}

/**
 * The bubble between both ends: it reaches its column first and keeps climbing.
 * `barGrowth`: what the bar grew since the tap (negative: it shrank back to one
 * line, its bottom stays, so this frame came down); the start stays where the text was.
 */
export function flightAt(start: { left: number; top: number }, end: { left: number; top: number }, progress: { shift: number; climb: number }, barGrowth: number): { left: number; top: number } {
  'worklet';
  const from = start.top + barGrowth;
  return { left: start.left + (end.left - start.left) * progress.shift, top: from + (end.top - from) * progress.climb };
}

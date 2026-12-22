import { Easing, makeMutable, runOnUI, withTiming } from 'react-native-reanimated';
import { MOTION_CURVES } from '@lilachat/shared';

/**
 * The conversation lifted with the text in flight (CHAT-MOTION e), on the UI thread, from the tap
 * (José 22/12). FlashList grows its content only when the JS thread is free, so the scroll cannot
 * make the room in time: a transform lifts the list (`glideLift` of what the scroll has not covered)
 * and the scroll takes its place when it comes (`useScrollConTeclado`).
 */
export const glide = {
  /** How far the list should be lifted now, in px: it runs from 0 to `target` with the bubble. */
  want: makeMutable(0),
  /** Where `want` is going: the new row's height. */
  target: makeMutable(0),
  /** The scroll offset when the glide began; -1 while idle. */
  from: makeMutable(-1),
  /** What the scroll has covered of it, for `finishGlide`. */
  scrolled: makeMutable(0),
  /** The transform the list draws: what the scroll has not covered yet. */
  lift: makeMutable(0),
  /** How much the content grew since the glide began (the real row, once FlashList has it); 0 until then. */
  room: makeMutable(0),
  /** The flight was told the scroll took the lift's place. */
  told: makeMutable(false),
};

/** The content's height as the list last reported it, and as it was when the glide began. */
const content = { height: 0, atStart: -1 };

const SETTLE_MS = 150;
/** FlashList measures a new row in a second pass: the content is the row's once it held this long. */
const CONTENT_STABLE_MS = 300;
let stable: ReturnType<typeof setTimeout> | undefined;
const standard = Easing.bezier(...MOTION_CURVES.standard);

/** Who hears that the scroll took the lift's place (the flight, so its row shows where it lands). */
export const glideListeners = { caught: () => {} };
export const glideCaught = () => glideListeners.caught();

/** The list starts its lift with the bubble's own time and curve; a second text adds its row on top. */
export function startGlide(by: number, durationMs: number): void {
  const chained = content.atStart >= 0;
  if (!chained) content.atStart = content.height;
  runOnUI((add: number, duration: number, fresh: boolean) => {
    'worklet';
    if (fresh) {
      glide.room.value = 0;
      glide.told.value = false;
    }
    const target = glide.want.value > 0 ? glide.target.value + add : add;
    glide.target.value = target;
    glide.want.value = withTiming(target, { duration, easing: standard });
  })(by, durationMs, !chained);
}

/**
 * The list measured its content (`onContentSizeChange`). During a glide, what it grew is the room the
 * scroll can take over, in the same UI frame as the lift gives it back (`useScrollConTeclado`).
 */
export function contentMeasured(height: number): void {
  content.height = height;
  if (content.atStart < 0) return;
  const grown = Math.max(0, height - content.atStart);
  runOnUI((value: number) => {
    'worklet';
    glide.room.value = value;
  })(grown);
  // Once it stops changing, that is the row: a lift above it comes down to it, then the row may show.
  clearTimeout(stable);
  stable = setTimeout(() => {
    runOnUI(lowerToRoom)();
    stable = setTimeout(glideCaught, SETTLE_MS + 10);
  }, CONTENT_STABLE_MS);
}

function lowerToRoom(): void {
  'worklet';
  const room = glide.room.value;
  if (room <= 0 || glide.want.value <= 0 || room >= glide.target.value - 0.5) return;
  glide.target.value = room;
  glide.want.value = withTiming(room, { duration: SETTLE_MS, easing: standard });
}

/** The glide is over: the next one measures its room from the content as it is then. */
export function glideOver(): void {
  content.atStart = -1;
}

/**
 * The flight ended: the scroll keeps what it took and the lift is given back. A flight that left at its
 * cap with nothing taken (no row came) brings the list down instead of jumping.
 */
export function finishGlide(): void {
  glideOver();
  clearTimeout(stable);
  runOnUI(() => {
    'worklet';
    if (glide.want.value <= 0) return;
    const covered = Math.max(0, glide.scrolled.value);
    const reset = () => {
      'worklet';
      glide.want.value = 0;
      glide.target.value = 0;
      glide.lift.value = 0;
    };
    if (covered >= glide.want.value - 0.5) return reset();
    glide.target.value = covered;
    glide.want.value = withTiming(covered, { duration: SETTLE_MS, easing: standard }, (done) => {
      if (done) reset();
    });
  })();
}


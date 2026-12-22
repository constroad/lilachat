import { Easing, makeMutable, runOnUI, withTiming } from 'react-native-reanimated';
import { MOTION_CURVES } from '@lilachat/shared';
import { ROOM_CAP_MS, glideSettlesOn } from './sendFlight';

/**
 * The conversation lifted with the text in flight (CHAT-MOTION e), on the UI thread, from the tap
 * (José 22/12). FlashList grows its content only when the JS thread is free, so a room at the end of
 * the content, as tall as the glide, gives the scroll where to go at once; the row mounts into it unseen.
 * Only the scroll moves the list: a transform that handed over to it showed a frame out of step, and a
 * room that shrank as the row came cut the scroll short when FlashList then measured the row smaller.
 */
export const glide = {
  /** How far the list should be lifted now, in px: it runs from 0 to `target` with the bubble. */
  want: makeMutable(0),
  /** Where `want` is going: the new row's height. */
  target: makeMutable(0),
  /** The scroll offset when the glide began; -1 while idle. */
  from: makeMutable(-1),
  /** How much the content grew since the glide began, measured on the committed views (the real row). */
  grown: makeMutable(0),
  /** The content's height when the glide began, measured between its two marks (`ListaDeMensajes`). */
  content0: makeMutable(-1),
  /** The room at the end of the content the scroll stands on: the whole glide, until it ends. */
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
/** The open chat's scroll runs the glide frame by frame only while there is one (`useScrollConTeclado`). */
export const glideDriver = { run: (_on: boolean) => {} };
export const glideCaught = () => glideListeners.caught();
/**
 * From the tap until the glide is over, only the glide scrolls the list (`useScrollConTeclado`); never
 * past the flight's cap, so a glide nobody ended (the chat closed mid-flight) cannot keep the list still.
 */
let ownedUntil = 0;
export const glideOwnsScroll = () => Date.now() < ownedUntil;

/** The list starts its lift with the bubble's own time and curve; a second text adds its row on top. */
export function startGlide(by: number, durationMs: number): void {
  const chained = content.atStart >= 0;
  if (!chained) content.atStart = content.height;
  clearTimeout(stopTimer);
  ownedUntil = Date.now() + ROOM_CAP_MS + SETTLE_MS;
  glideDriver.run(true);
  runOnUI((add: number, duration: number, fresh: boolean) => {
    'worklet';
    if (fresh) {
      glide.grown.value = 0;
      glide.told.value = false;
      glide.content0.value = -1;
      glide.from.value = -1;
    }
    const target = glide.want.value > 0 ? glide.target.value + add : add;
    glide.target.value = target;
    // The room goes first, so the scroll has it from its first frame; it stays until the glide ends.
    glide.room.value = target;
    glide.want.value = withTiming(target, { duration, easing: standard });
  })(by, durationMs, !chained);
}

/** The list measured its content (`onContentSizeChange`): once it stops changing, the row is in. */
export function contentMeasured(height: number): void {
  content.height = height;
  if (content.atStart < 0) return;
  // Once it stops changing, that is the row: the glide settles on it, then the row may show.
  clearTimeout(stable);
  stable = setTimeout(() => {
    runOnUI(settleOnRow)();
    stable = setTimeout(glideCaught, SETTLE_MS + 10);
  }, CONTENT_STABLE_MS);
}

function settleOnRow(): void {
  'worklet';
  const target = glide.target.value;
  const on = glideSettlesOn(target, glide.grown.value);
  if (glide.want.value <= 0 || on === target) return;
  glide.target.value = on;
  glide.want.value = withTiming(on, { duration: SETTLE_MS, easing: standard });
}

/** The glide is over: the next one measures its room from the content as it is then. */
export function glideOver(): void {
  content.atStart = -1;
}

/**
 * The flight ended: the scroll stays on the row and the room goes. Standing past the row (it came shorter,
 * or never came at the cap), the list comes down to it first instead of jumping.
 */
export function finishGlide(): void {
  glideOver();
  clearTimeout(stable);
  runOnUI(() => {
    'worklet';
    if (glide.want.value <= 0) return;
    const covered = Math.max(0, glide.grown.value);
    const reset = () => {
      'worklet';
      glide.want.value = 0;
      glide.target.value = 0;
      glide.room.value = 0;
    };
    if (covered >= glide.want.value - 0.5) return reset();
    glide.target.value = covered;
    glide.want.value = withTiming(covered, { duration: SETTLE_MS, easing: standard }, (done) => {
      if (done) reset();
    });
  })();
  clearTimeout(stopTimer);
  stopTimer = setTimeout(() => {
    ownedUntil = 0;
    glideDriver.run(false);
  }, SETTLE_MS + 100);
}

let stopTimer: ReturnType<typeof setTimeout> | undefined;


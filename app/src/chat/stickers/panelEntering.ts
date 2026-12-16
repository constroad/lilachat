import { Easing, Keyframe } from 'react-native-reanimated';
import { ITEM_RISE, MAX_STAGGERED, ONE_UI_CURVE, riseDelayMs, SHEET_RISE } from './panelMotion';

/**
 * The Reanimated entries of the stickers panel (José 15/12): built once, here,
 * so a render never makes new ones. `entering` only plays when the view mounts.
 */
const curve = Easing.bezier(...ONE_UI_CURVE);

const riseFrom = (offset: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateY: offset }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: curve },
  });

/** The first ten cells, each 35 ms after the one before. */
const ITEM_ENTRIES = Array.from({ length: MAX_STAGGERED }, (_, index) => riseFrom(ITEM_RISE.offset).duration(ITEM_RISE.durationMs).delay(riseDelayMs(index) ?? 0));
/** The sticker editor coming up (prototype `.vw.ed{animation:up .32s}`). */
const SHEET_ENTRY = riseFrom(SHEET_RISE.offset).duration(SHEET_RISE.durationMs);

/** The entry of the cell at `index`; undefined past the tenth or with reduced motion. */
export function itemEntering(index: number, reducedMotion: boolean) {
  return riseDelayMs(index, reducedMotion) === null ? undefined : ITEM_ENTRIES[index];
}

/** The entry of a full-screen editor or a sheet's body; undefined with reduced motion. */
export function sheetEntering(reducedMotion: boolean) {
  return reducedMotion ? undefined : SHEET_ENTRY;
}

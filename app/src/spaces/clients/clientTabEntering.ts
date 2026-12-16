import { Easing, Keyframe } from 'react-native-reanimated';
import { MAX_STAGGERED, ONE_UI_CURVE, TAB_RISE, tabRiseDelayMs } from './clientTabMotion';

/**
 * The Reanimated entries of a client channel's tabs (José 15/12): built once,
 * here, so a render never makes new ones. `entering` only plays when the view
 * mounts, that is, when the tab opens or its rows arrive.
 */
const curve = Easing.bezier(...ONE_UI_CURVE);

/** A new Keyframe each time: `duration` and `delay` change the instance they are called on. */
const rise = () =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateY: TAB_RISE.offset }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: curve },
  });

const ROW_ENTRIES = Array.from({ length: MAX_STAGGERED }, (_, index) => rise().duration(TAB_RISE.durationMs).delay(tabRiseDelayMs(index) ?? 0));

/** The entry of the row at `index`; undefined past the tenth or with reduced motion. */
export function tabRowEntering(index: number, reducedMotion: boolean) {
  return tabRiseDelayMs(index, reducedMotion) === null ? undefined : ROW_ENTRIES[index];
}

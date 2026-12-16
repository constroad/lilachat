import { useEffect, useState } from 'react';
import type { TextInput } from 'react-native';
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { MOTION_CURVES, motionDuration } from '@lilachat/shared';

/** The writing field with nothing in it: one line, as tall as the round buttons beside it. */
export const EMPTY_FIELD_DP = 50;
/** `py-3` of the field, top and bottom. */
const FIELD_PADDING_DP = 24;

/** Taller only with the phone's large letters: one line never gets cut. */
export const emptyFieldHeight = (lineDp: number, fontScale: number): number => Math.max(EMPTY_FIELD_DP, Math.ceil(lineDp * fontScale) + FIELD_PADDING_DP);

const standard = Easing.bezier(...MOTION_CURVES.standard);

/**
 * The bar after sending several lines goes back to one little by little
 * (CHAT-MOTION e): the field empties at once, and the box around it keeps the
 * height it had and lets it go. `pinned` holds that height in the very render
 * that empties the field: the animated box only has it one frame later.
 */
export function useFieldCollapse(reducedMotion: boolean) {
  const held = useSharedValue(0);
  const [pinned, setPinned] = useState<number | undefined>(undefined);
  const collapseFrom = (field: TextInput | null) => {
    field?.measureInWindow((_x, _y, _width, height) => {
      if (reducedMotion || height <= EMPTY_FIELD_DP + 1) return;
      setPinned(height);
      held.value = height;
    });
  };
  useEffect(() => {
    if (pinned === undefined) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        setPinned(undefined);
        held.value = withTiming(EMPTY_FIELD_DP, { duration: motionDuration('resize', false), easing: standard });
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [pinned, held]);
  const collapseStyle = useAnimatedStyle(() => ({ minHeight: held.value }));
  return { collapseFrom, collapseStyle, pinned };
}

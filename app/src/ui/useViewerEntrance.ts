import { useEffect } from 'react';
import { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

/** The prototype's `zin` (José 15/12, One UI): a viewer grows from 94 % and fades in, once, when it appears. */
export const VIEWER_IN_MS = 260;
export const VIEWER_IN_SCALE = 0.94;
export const VIEWER_IN_EASE = Easing.bezier(0.2, 0.9, 0.25, 1);

/** The scale a viewer has at `progress` (0 = just appearing, 1 = in place). */
export function viewerScaleAt(progress: number): number {
  'worklet';
  return VIEWER_IN_SCALE + (1 - VIEWER_IN_SCALE) * progress;
}

/**
 * The entrance of a viewer that has no photo flying out of a bubble (the PDF,
 * a profile photo): runs when `shown` turns true, never on a re-render. With
 * reduced motion it is simply there.
 */
export function useViewerEntrance(shown: boolean) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(shown && !reducedMotion ? 0 : 1);
  useEffect(() => {
    if (!shown) return;
    if (reducedMotion) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withTiming(1, { duration: VIEWER_IN_MS, easing: VIEWER_IN_EASE });
  }, [shown, reducedMotion, progress]);
  return useAnimatedStyle(() => ({ opacity: progress.value, transform: [{ scale: viewerScaleAt(progress.value) }] }));
}

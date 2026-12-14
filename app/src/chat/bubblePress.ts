import { useCallback } from 'react';
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

/** The bubble under the finger (José 14/12, against WhatsApp): a touch dims and shrinks it a little. */
const PRESSED_SCALE = 0.98;
const PRESSED_OPACITY = 0.85;
const PRESS_IN_MS = 90;
const PRESS_OUT_MS = 160;
/** The wait before a touch counts as a press (a scroll starts within it). */
export const PRESS_DELAY_MS = 80;

/** Press feedback that animates on the UI thread; the touch only starts it. */
export function useBubblePress() {
  const pressed = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - (1 - PRESSED_OPACITY) * pressed.value,
    transform: [{ scale: 1 - (1 - PRESSED_SCALE) * pressed.value }],
  }));
  const onPressIn = useCallback(() => {
    pressed.value = withTiming(1, { duration: PRESS_IN_MS, easing: Easing.out(Easing.quad) });
  }, [pressed]);
  const onPressOut = useCallback(() => {
    pressed.value = withTiming(0, { duration: PRESS_OUT_MS, easing: Easing.out(Easing.quad) });
  }, [pressed]);
  return { style, onPressIn, onPressOut };
}

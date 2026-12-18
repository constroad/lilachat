import { useEffect } from 'react';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Rect } from 'react-native-svg';
import { LIVE_FILL_MS, MOTION_CURVES } from '@lilachat/shared';
import { useLiveFrom } from './liveCard';

const standard = Easing.bezier(...MOTION_CURVES.standard);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const clamp = (share: number) => Math.min(1, Math.max(0, share));

/**
 * A share (0-1) that, when it changes while on screen, goes from the old one to the new one once (José 17/12); up or
 * down alike. The number written beside it is already the real one. Reduced motion: straight to the new one.
 */
function useLiveShare(part: string, share: number) {
  const reduced = useReducedMotion();
  const from = useLiveFrom(part, share);
  const shown = useSharedValue(clamp(share));
  useEffect(() => {
    if (from === null || reduced) {
      shown.value = clamp(share);
      return;
    }
    shown.value = clamp(from);
    shown.value = withTiming(clamp(share), { duration: LIVE_FILL_MS, easing: standard });
    // `from` is read at the change of `share` only: a render without a change never restarts it.
  }, [share]);
  return shown;
}

/** The «m³ despachados» bar (block `progress`). */
export function LiveBarFill({ share, color }: { share: number; color: string }) {
  const shown = useLiveShare('bar', share);
  const style = useAnimatedStyle(() => ({ width: `${shown.value * 100}%` }));
  return <Animated.View testID="progreso-relleno" className="h-full rounded-full" style={[{ backgroundColor: color }, style]} />;
}

/** A tank's liquid (block `tank`), keyed by the tank's name within its card. */
export function LiveTankLiquid({ name, level, width, height, radius, color }: { name: string; level: number; width: number; height: number; radius: number; color: string }) {
  const shown = useLiveShare(`tank:${name}`, level);
  const props = useAnimatedProps(() => {
    const filled = Math.round(shown.value * height);
    return { y: height - filled, height: filled, opacity: filled > 0 ? 1 : 0 };
  });
  return <AnimatedRect x={1} width={width - 2} rx={radius} fill={color} animatedProps={props} />;
}

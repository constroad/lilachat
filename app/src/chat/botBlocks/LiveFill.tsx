import { useEffect, type ReactNode } from 'react';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Rect } from 'react-native-svg';
import { LIVE_FILL_MS, MOTION_CURVES, MOTION_MS } from '@lilachat/shared';
import { useLiveEntry, useLiveFrom } from './liveCard';

const standard = Easing.bezier(...MOTION_CURVES.standard);
const decelerate = Easing.bezier(...MOTION_CURVES.decelerate);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const clamp = (share: number) => Math.min(1, Math.max(0, share));

/** A part's entry (`useLiveEntry`): its key and the delay of its fill, or null when it shows as it is. */
export type LiveEntry = { key: string | null; delay: number | null };

/**
 * A share (0-1) that fills from empty the first time its card appears (José 18/12), and that, when it changes while on
 * screen, goes from the old one to the new one once (José 17/12). The number written beside it is already the real one.
 * All on the UI thread (Reanimated); reduced motion: straight to the value.
 */
function useLiveShare(part: string, share: number, entry: LiveEntry) {
  const reduced = useReducedMotion();
  const from = useLiveFrom(part, share);
  const fills = entry.delay !== null && !reduced;
  const shown = useSharedValue(fills ? 0 : clamp(share));
  useEffect(() => {
    if (from !== null && !reduced) {
      shown.value = clamp(from);
      shown.value = withTiming(clamp(share), { duration: LIVE_FILL_MS, easing: standard });
    } else if (fills) {
      shown.value = 0;
      shown.value = withDelay(entry.delay!, withTiming(clamp(share), { duration: LIVE_FILL_MS, easing: decelerate }));
    } else {
      shown.value = clamp(share);
    }
    // Only a change of the value or of the card starts it: a render without one never restarts it.
  }, [share, entry.key]);
  return shown;
}

/** The «m³ despachados» bar (block `progress`): it grows from zero when its card appears. */
export function LiveBarFill({ share, color }: { share: number; color: string }) {
  const shown = useLiveShare('bar', share, useLiveEntry('bar'));
  const style = useAnimatedStyle(() => ({ width: `${shown.value * 100}%` }));
  return <Animated.View testID="progreso-relleno" className="h-full rounded-full" style={[{ backgroundColor: color }, style]} />;
}

/** A tank's liquid (block `tank`), keyed by the tank's name within its card; `entry` from `useLiveEntry(tank:name)`. */
export function LiveTankLiquid({ name, level, width, height, radius, color, entry }: { name: string; level: number; width: number; height: number; radius: number; color: string; entry: LiveEntry }) {
  const shown = useLiveShare(`tank:${name}`, level, entry);
  const props = useAnimatedProps(() => {
    const filled = Math.round(shown.value * height);
    return { y: height - filled, height: filled, opacity: filled > 0 ? 1 : 0 };
  });
  return <AnimatedRect x={1} width={width - 2} rx={radius} fill={color} animatedProps={props} />;
}

/** What follows a fill (a tank's «Saludable / Bajo el mínimo»): it fades in once the liquid got to its level. */
export function AfterFill({ entry, children }: { entry: LiveEntry; children: ReactNode }) {
  const reduced = useReducedMotion();
  const fades = entry.delay !== null && !reduced;
  const opacity = useSharedValue(fades ? 0 : 1);
  useEffect(() => {
    opacity.value = fades ? withDelay(entry.delay! + LIVE_FILL_MS, withTiming(1, { duration: MOTION_MS.imageFade, easing: standard })) : 1;
  }, [entry.key]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

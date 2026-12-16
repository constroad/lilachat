import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { MOTION_CURVES, MOTION_MS, flightFrom, messageEnterFrom } from '@lilachat/shared';
import { liveArrivals } from './liveArrivals';

const decelerate = Easing.bezier(...MOTION_CURVES.decelerate);

/**
 * Every cell of the conversation, so a recycled cell never switches between a
 * wrapper and none. It plays an arrival when the list said its row arrived
 * live (`liveArrivals`, CHAT-MOTION e): someone else's rises 8 dp and slides
 * 6 dp from its side; one's own flies from where its text was in the composer
 * to its place (Claude Code, second video), or just rises if that was not
 * measured. Any other cell stays at rest.
 */
export function ArriveLive(props: { cellKey: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const ref = useRef<View>(null);
  const shown = useRef<string | null>(null);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const { cellKey } = props;
  useLayoutEffect(() => {
    if (shown.current === cellKey) return;
    shown.current = cellKey;
    const settle = (duration: number) => {
      const timing = { duration, easing: decelerate };
      dx.value = withTiming(0, timing);
      dy.value = withTiming(0, timing);
      scale.value = withTiming(1, timing);
      opacity.value = withTiming(1, timing);
    };
    const arrival = liveArrivals.take(cellKey, Date.now());
    if (!arrival || reduced) {
      dx.value = 0;
      dy.value = 0;
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    const enter = messageEnterFrom(arrival.own);
    opacity.value = 0;
    dx.value = enter.shiftXDp;
    dy.value = enter.riseDp;
    const origin = arrival.own ? liveArrivals.takeOrigin(Date.now()) : null;
    if (!origin) return settle(MOTION_MS.messageIn);
    ref.current?.measureInWindow((x, y, width, height) => {
      const from = flightFrom(origin, { x, y, width, height });
      if (!from) return settle(MOTION_MS.messageIn);
      dx.value = from.dx;
      dy.value = from.dy;
      scale.value = from.scale;
      opacity.value = 1;
      settle(MOTION_MS.sendFlight);
    });
  }, [cellKey, reduced, dx, dy, scale, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateX: dx.value }, { translateY: dy.value }, { scale: scale.value }] }));
  return (
    <Animated.View ref={ref} collapsable={false} style={style}>
      {props.children}
    </Animated.View>
  );
}

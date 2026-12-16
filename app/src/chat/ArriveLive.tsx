import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { MOTION_CURVES, MOTION_MS, messageEnterFrom } from '@lilachat/shared';
import { liveArrivals } from './liveArrivals';
import { sendFlight } from './sendFlight';

const decelerate = Easing.bezier(...MOTION_CURVES.decelerate);

/**
 * Every cell of the conversation, so a recycled cell never switches between a
 * wrapper and none. It plays an arrival when the list said its row arrived
 * live (`liveArrivals`, CHAT-MOTION e): someone else's rises and slides from
 * its side; one's own photo rises from the bar; one's own text is the bubble
 * that flies over the bar (`SendFlightLayer`), so its row waits unseen and
 * takes its place when it lands. Any other cell stays at rest.
 */
export function ArriveLive(props: { cellKey: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const shown = useRef<string | null>(null);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const [hiddenFirst] = useState(() => !reduced && liveArrivals.expects(props.cellKey, Date.now()));
  const opacity = useSharedValue(hiddenFirst ? 0 : 1);
  const waits = useRef(false);
  const { cellKey } = props;
  useLayoutEffect(() => {
    if (shown.current === cellKey) return;
    shown.current = cellKey;
    const arrival = liveArrivals.take(cellKey, Date.now());
    const flies = arrival?.own === true && sendFlight.claim(cellKey, Date.now());
    waits.current = flies;
    if (!arrival || reduced || flies) {
      dx.value = 0;
      dy.value = 0;
      opacity.value = flies ? 0 : 1;
      return;
    }
    const enter = messageEnterFrom(arrival.own);
    const timing = { duration: MOTION_MS.messageIn, easing: decelerate };
    opacity.value = 0;
    dx.value = enter.shiftXDp;
    dy.value = enter.riseDp;
    opacity.value = withTiming(1, timing);
    dx.value = withTiming(0, timing);
    dy.value = withTiming(0, timing);
  }, [cellKey, reduced, dx, dy, opacity]);
  // The row that waits for its flight shows when the store lets it go, whatever the reason.
  useEffect(() => {
    if (!waits.current) return;
    const showWhenFree = () => {
      if (!waits.current || sendFlight.holds(cellKey)) return;
      waits.current = false;
      opacity.value = 1;
    };
    showWhenFree();
    return sendFlight.subscribe(showWhenFree);
  }, [cellKey, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateX: dx.value }, { translateY: dy.value }] }));
  return (
    // Faded as one piece: otherwise the bubble's color shows through the photo over it.
    <Animated.View style={style} needsOffscreenAlphaCompositing>
      {props.children}
    </Animated.View>
  );
}

import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { dotAt, ORBIT, ORBIT_TOTAL_MS, orbitAt } from '@lilachat/shared';

/** The ring's box: three dots 6.5 dp apart, room for the one in front. */
const BOX = { width: 22, height: 14 };

function Dot({ index, clock, still, color }: { index: number; clock: SharedValue<number>; still: boolean; color: string }) {
  const style = useAnimatedStyle(() => {
    const look = still ? { ...orbitAt(index, 0), opacity: 1 } : dotAt(index, clock.value);
    return { opacity: look.opacity, transform: [{ translateX: look.x }, { translateY: look.y }, { scale: look.scale }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: BOX.width / 2 - ORBIT.dot / 2, top: BOX.height / 2 - ORBIT.dot / 2, width: ORBIT.dot, height: ORBIT.dot, borderRadius: ORBIT.dot, backgroundColor: color }, style]} />;
}

/**
 * The three dots of «está escribiendo» (CHAT-MOTION e, `shared/typingOrbit`), on the row's clock (`useTypingClock`):
 * from the moment the row mounts to the cap, never endless. With reduced motion, the three dots still.
 */
export function TypingOrbit({ color, clock }: { color: string; clock: SharedValue<number> }) {
  const still = useReducedMotion();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={BOX}>
      {[0, 1, 2].map((index) => <Dot key={index} index={index} clock={clock} still={still} color={color} />)}
    </View>
  );
}

/** A clock for a row that shows the dots and a word: both read the same time. */
export function useTypingClock(): SharedValue<number> {
  const still = useReducedMotion();
  const clock = useSharedValue(still ? ORBIT_TOTAL_MS : 0);
  useEffect(() => {
    if (still) return undefined;
    clock.value = withTiming(ORBIT_TOTAL_MS, { duration: ORBIT_TOTAL_MS, easing: Easing.linear });
    return () => cancelAnimation(clock);
  }, [still, clock]);
  return clock;
}

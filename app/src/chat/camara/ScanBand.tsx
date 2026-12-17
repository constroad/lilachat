import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

const BAND = 96;
const SWEEP_MS = 1100;
const FROM = 0.12;
const TO = 0.5;
const GLOW = 'linear-gradient(rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.28))';

/** Down and up the photo while its number is read: something is at work (José 17/12). It lives only as long as the reading. */
export function ScanBand() {
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (reduced) return undefined;
    sweep.value = withRepeat(withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(sweep);
  }, [reduced, sweep]);
  const place = useAnimatedStyle(() => ({ transform: [{ translateY: height * (FROM + (TO - FROM) * sweep.value) }] }));
  return <Animated.View pointerEvents="none" className="absolute inset-x-0 top-0 border-b-[3px] border-white/90" style={[{ height: BAND, experimental_backgroundImage: GLOW }, place]} />;
}

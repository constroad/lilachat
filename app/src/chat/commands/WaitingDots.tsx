import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { PENDING_GIVE_UP_MS } from '@lilachat/shared';

const DOTS = [0, 1, 2];
const BEAT_MS = 1000;
const RISE_MS = 300;
const STAGGER_MS = 150;
const RISE_DP = 4;
const REST_OPACITY = 0.3;
/** Never endless: as long as an app may take to answer. */
const BEATS = Math.ceil(PENDING_GIVE_UP_MS / BEAT_MS);

function Dot(props: { index: number; still: boolean }) {
  const lift: SharedValue<number> = useSharedValue(0);
  const { index, still } = props;
  useEffect(() => {
    if (still) return;
    const beat = withSequence(withTiming(1, { duration: RISE_MS }), withTiming(0, { duration: RISE_MS }), withTiming(0, { duration: BEAT_MS - RISE_MS * 2 }));
    lift.value = withDelay(index * STAGGER_MS, withRepeat(beat, BEATS));
  }, [index, still, lift]);
  const style = useAnimatedStyle(() => ({ opacity: REST_OPACITY + (1 - REST_OPACITY) * lift.value, transform: [{ translateY: -RISE_DP * lift.value }] }));
  return <Animated.View style={style} className="h-[9px] w-[9px] rounded-full bg-primary" />;
}

/** The app is thinking (prototype `.dots`). */
export function WaitingDots(props: { testID: string; label: string }) {
  const still = useReducedMotion();
  return (
    <View testID={props.testID} accessible accessibilityLabel={props.label} className="flex-row px-1 pb-1 pt-2" style={{ gap: 6 }}>
      {DOTS.map((index) => <Dot key={index} index={index} still={still} />)}
    </View>
  );
}

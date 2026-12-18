import { useEffect, useRef } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, withTiming } from 'react-native-reanimated';
import { Check, CloudUpload, TriangleAlert } from 'lucide-react-native';
import { MOTION_CURVES, MOTION_MS, ORBIT, type BandMark } from '@lilachat/shared';

const decelerate = Easing.bezier(...MOTION_CURVES.decelerate);

/** The new line rises 4 dp into place, the way a new word comes beside the dots (CHAT-MOTION e). */
function rise() {
  'worklet';
  const timing = { duration: ORBIT.wordIn, easing: decelerate };
  return { initialValues: { opacity: 0, transform: [{ translateY: ORBIT.rise }] }, animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }] } };
}
/** The check grows in once everything went. */
function grow() {
  'worklet';
  const timing = { duration: MOTION_MS.liveMark, easing: decelerate };
  return { initialValues: { opacity: 0, transform: [{ scale: 0.6 }] }, animations: { opacity: withTiming(1, timing), transform: [{ scale: withTiming(1, timing) }] } };
}

/** Whether this is a change seen live, not the band as it was when the screen opened. */
function useChanged(): boolean {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);
  return mounted.current;
}

/**
 * The band's mark and line (José 17/12): the count goes down with each one that goes, rising into place; once all
 * went, a check; with one refused, never a check (`bandMark`). Reduced motion: Reanimated skips these by the system's
 * setting.
 */
export function BandLine({ line, mark, ink }: { line: string; mark: BandMark; ink: string }) {
  const live = useChanged();
  const Icon = mark === 'done' ? Check : mark === 'alert' ? TriangleAlert : CloudUpload;
  return (
    <View className="shrink flex-row items-center gap-2">
      <Animated.View key={mark} testID={`franja-marca-${mark}`} entering={live && mark === 'done' ? grow : undefined}>
        <Icon size={17} color={ink} />
      </Animated.View>
      <Animated.View key={line} entering={live ? rise : undefined} className="shrink">
        <Text numberOfLines={1} style={{ color: ink, fontVariant: ['tabular-nums'] }} className="text-[14px] font-semibold">{line}</Text>
      </Animated.View>
    </View>
  );
}

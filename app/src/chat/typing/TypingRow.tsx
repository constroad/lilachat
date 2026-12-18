import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { MOTION_CURVES, motionDuration, typingFaces } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { useColores } from '../../ui/tema';
import { TypingOrbit, useTypingClock } from './TypingOrbit';

const FACE = 24;
const ROW = 36;
const standard = Easing.bezier(...MOTION_CURVES.standard);

/**
 * Who is writing, at the end of the conversation where their message will land (José 17/12, CHAT-MOTION e): their face
 * (up to three in a group) and the dots, no words. It opens its height in 160 ms, so the list follows it at the end and
 * whoever reads above stays still; it goes in one frame, when their message takes its place. The header keeps saying it.
 */
export function TypingRow({ ids, faceOf, nameOf }: { ids: readonly string[]; faceOf: (id: string) => string | undefined; nameOf: (id: string) => string }) {
  const colors = useColores();
  const reduced = useReducedMotion();
  const clock = useTypingClock();
  const height = useSharedValue(0);
  useEffect(() => {
    height.value = withTiming(ROW, { duration: motionDuration('typingFade', reduced), easing: standard });
  }, [height, reduced]);
  const grow = useAnimatedStyle(() => ({ height: height.value, opacity: height.value / ROW }));
  const faces = typingFaces(ids);
  return (
    <Animated.View testID="fila-escribiendo" accessible accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={`${faces.map(nameOf).join(', ')} ${faces.length > 1 ? 'están' : 'está'} escribiendo`} style={[{ overflow: 'hidden' }, grow]}>
      <View className="flex-row items-center pt-1.5" style={{ gap: 8, height: ROW }}>
        <View className="flex-row">
          {faces.map((id, index) => (
            <View key={id} style={{ marginLeft: index ? -8 : 0, borderRadius: FACE, borderWidth: 2, borderColor: colors.background }}>
              <Avatar nombre={nameOf(id)} foto={faceOf(id)} tamano={FACE} />
            </View>
          ))}
        </View>
        <View className="h-7 justify-center rounded-full bg-burbuja-ajena px-2.5">
          <TypingOrbit color={colors['on-surface-variant']} clock={clock} />
        </View>
      </View>
    </Animated.View>
  );
}

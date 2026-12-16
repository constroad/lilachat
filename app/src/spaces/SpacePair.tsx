import { useEffect } from 'react';
import { View } from 'react-native';
import { Link2 } from 'lucide-react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { markFeedback, type WorkspacePreview } from '@lilachat/shared';
import { ObrixMark } from '../ui/ObrixMark';
import type { MarkAnswer } from '../ui/markAnswer';
import { useColores } from '../ui/tema';
import { SpaceLogo } from './SpaceSwitcherSheet';

const SIZE = 72;
const LINK = 34;
const GAP = 12;
/** The mark alone is in the middle; with the company beside it, the middle is the link. */
const MARK_SHIFT = (SIZE + LINK) / 2 + GAP;
const OUT = Easing.out(Easing.cubic);

/** The company of a good code comes in beside the Obrix mark (José 16/12, prototype `unirse`). */
export function SpacePair({ space, answer }: { space: WorkspacePreview | null; answer: MarkAnswer }) {
  const colors = useColores();
  const { pair } = markFeedback({ reducedMotion: useReducedMotion() });
  const joined = useSharedValue(0);
  const linked = useSharedValue(0);
  const found = space !== null;
  useEffect(() => {
    joined.value = found ? withTiming(1, { duration: pair.ms, easing: OUT }) : 0;
    linked.value = found ? withDelay(pair.linkDelay, withTiming(1, { duration: pair.ms / 2, easing: OUT })) : 0;
  }, [found, joined, linked, pair.linkDelay, pair.ms]);
  const markStyle = useAnimatedStyle(() => ({ transform: [{ translateX: found ? MARK_SHIFT * (1 - joined.value) : 0 }] }));
  const linkStyle = useAnimatedStyle(() => ({ opacity: linked.value, transform: [{ scale: pair.fromScale + (1 - pair.fromScale) * linked.value }] }));
  const logoStyle = useAnimatedStyle(() => ({ opacity: joined.value, transform: [{ translateX: pair.fromX * (1 - joined.value) }, { scale: pair.fromScale + (1 - pair.fromScale) * joined.value }] }));
  return (
    <View className="flex-row items-center" style={{ gap: GAP, minHeight: SIZE }}>
      <Animated.View style={markStyle}><ObrixMark tamano={SIZE} motion="draw" answer={answer} /></Animated.View>
      {space ? (
        <>
          <Animated.View style={[linkStyle, { width: LINK, height: LINK }]} className="items-center justify-center rounded-full bg-primary/10"><Link2 size={20} color={colors.primary} /></Animated.View>
          <Animated.View testID="logo-de-la-empresa" style={logoStyle}><SpaceLogo space={space} size={SIZE} /></Animated.View>
        </>
      ) : null}
    </View>
  );
}

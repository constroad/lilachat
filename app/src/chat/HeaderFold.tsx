import { createContext, useContext, useEffect, type ReactNode } from 'react';
import type { NativeScrollEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { MOTION_CURVES, headerFoldLook, headerFoldProgress, motionDuration } from '@lilachat/shared';

/**
 * The chat header's fold (José 15/12, `specs/CHAT-MOTION.spec.md` b): as the
 * conversation is scrolled back into its history, the subtitle under the name
 * fades and lifts, the name shrinks a little and a hairline appears under the
 * bar. The bar never changes height and nothing unmounts.
 *
 * The list reports its scroll from JS every 100 ms (`scrollEventThrottle`, kept
 * low on purpose for the JS thread), so each report glides to its value on the
 * UI thread in those same 100 ms instead of stepping.
 */
const REPORT_GLIDE_MS = 100;
const glide = Easing.bezier(...MOTION_CURVES.standard);

const FoldContext = createContext<SharedValue<number> | null>(null);

export function HeaderFoldProvider(props: { children: ReactNode }) {
  const progress = useSharedValue(0);
  return <FoldContext.Provider value={progress}>{props.children}</FoldContext.Provider>;
}

/** What the list calls on every scroll report: how far it is from the newest message. */
export function useReportFoldScroll(): (event: NativeScrollEvent) => void {
  const progress = useContext(FoldContext);
  return (event) => {
    if (!progress) return;
    const distanceFromEnd = event.contentSize.height - event.contentOffset.y - event.layoutMeasurement.height;
    const next = headerFoldProgress(distanceFromEnd);
    if (Math.abs(next - progress.value) < 0.01) return;
    progress.value = withTiming(next, { duration: REPORT_GLIDE_MS, easing: glide });
  };
}

function useFold() {
  const fallback = useSharedValue(0);
  return useContext(FoldContext) ?? fallback;
}

/**
 * The subtitle. `keepOpen` (someone is typing) brings it back even folded: the
 * typing line lives in its place and must be seen (CHAT-MOTION e).
 */
export function FoldingSubtitle(props: { children: ReactNode; keepOpen: boolean }) {
  const progress = useFold();
  const reduced = useReducedMotion();
  const open = useSharedValue(props.keepOpen ? 1 : 0);
  useEffect(() => {
    open.value = withTiming(props.keepOpen ? 1 : 0, { duration: motionDuration('typingFade', reduced), easing: glide });
  }, [props.keepOpen, reduced, open]);
  const style = useAnimatedStyle(() => {
    const look = headerFoldLook(progress.value * (1 - open.value));
    return { opacity: look.subtitleOpacity, transform: [{ translateY: look.subtitleShiftDp }] };
  });
  return <Animated.View style={style}>{props.children}</Animated.View>;
}

export function FoldingTitle(props: { children: ReactNode }) {
  const progress = useFold();
  const style = useAnimatedStyle(() => ({ transform: [{ scale: headerFoldLook(progress.value).titleScale }] }));
  return <Animated.View style={[{ flex: 1, minWidth: 0, transformOrigin: 'left center' }, style]}>{props.children}</Animated.View>;
}

/** The hairline under the bar once the history is scrolled under it. */
export function FoldDivider(props: { className: string }) {
  const progress = useFold();
  const style = useAnimatedStyle(() => ({ opacity: headerFoldLook(progress.value).dividerOpacity }));
  return <Animated.View pointerEvents="none" className={props.className} style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1 }, style]} />;
}

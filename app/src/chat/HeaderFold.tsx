import { createContext, useContext, useEffect, type ReactNode } from 'react';
import type { NativeScrollEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { MOTION_CURVES, headerFoldLook, headerFoldProgress, motionDuration } from '@lilachat/shared';

/**
 * The chat header's fold (José 15/12, `specs/CHAT-MOTION.spec.md` b): as the
 * conversation is scrolled back into its history, the subtitle under the name
 * fades and lifts, the name comes down to the middle of the bar, the picture
 * shrinks beside it and a hairline appears under the bar. The bar never changes height and nothing unmounts.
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

/** The fold as each piece draws it. `keepOpen` (someone is typing) opens it back: the typing line must be seen (CHAT-MOTION e). */
function useOpenableFold(keepOpen: boolean) {
  const progress = useFold();
  const reduced = useReducedMotion();
  const open = useSharedValue(keepOpen ? 1 : 0);
  useEffect(() => {
    open.value = withTiming(keepOpen ? 1 : 0, { duration: motionDuration('typingFade', reduced), easing: glide });
  }, [keepOpen, reduced, open]);
  return { progress, open };
}

/** The line under the name. */
export function FoldingSubtitle(props: { children: ReactNode; keepOpen: boolean }) {
  const { progress, open } = useOpenableFold(props.keepOpen);
  const style = useAnimatedStyle(() => {
    const look = headerFoldLook(progress.value * (1 - open.value));
    return { opacity: look.subtitleOpacity, transform: [{ translateY: look.subtitleShiftDp }] };
  });
  return <Animated.View style={style}>{props.children}</Animated.View>;
}

/** The name: it takes the middle of the bar as its line goes. Without a line (`alone`) it is already there. */
export function FoldingTitle(props: { children: ReactNode; keepOpen: boolean; alone: boolean }) {
  const { progress, open } = useOpenableFold(props.keepOpen);
  const { alone } = props;
  const style = useAnimatedStyle(() => {
    const look = headerFoldLook(progress.value * (1 - open.value));
    return { transform: [{ translateY: alone ? 0 : look.titleShiftDp }, { scale: look.titleScale }] };
  }, [alone]);
  return <Animated.View style={[{ flex: 1, minWidth: 0, transformOrigin: 'left center' }, style]}>{props.children}</Animated.View>;
}

/** The chat's picture: a little smaller beside the folded name. */
export function FoldingPicture(props: { children: ReactNode }) {
  const progress = useFold();
  const style = useAnimatedStyle(() => ({ transform: [{ scale: headerFoldLook(progress.value).pictureScale }] }));
  return <Animated.View style={style}>{props.children}</Animated.View>;
}

/** The hairline under the bar once the history is scrolled under it. */
export function FoldDivider(props: { className: string }) {
  const progress = useFold();
  const style = useAnimatedStyle(() => ({ opacity: headerFoldLook(progress.value).dividerOpacity }));
  return <Animated.View pointerEvents="none" className={props.className} style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1 }, style]} />;
}

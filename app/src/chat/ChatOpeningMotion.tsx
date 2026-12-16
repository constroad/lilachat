import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, Keyframe, useReducedMotion } from 'react-native-reanimated';
import { MOTION_CURVES, MOTION_MS, SCREEN_SHIFT_DP } from '@lilachat/shared';
import { useInSidePanel } from '../ui/sidePanel';

/** A chat that comes into the panel: from the right and transparent, to its place. */
const PANEL_IN = new Keyframe({
  0: { opacity: 0, transform: [{ translateX: SCREEN_SHIFT_DP }] },
  100: { opacity: 1, transform: [{ translateX: 0 }], easing: Easing.bezier(...MOTION_CURVES.decelerate) },
}).duration(MOTION_MS.screenEnter);

/**
 * A chat as it opens (José 16/12, CHAT-MOTION a). Alone on the stack, the
 * stack's own transition moves the whole screen sideways and this adds
 * nothing: content rising inside a screen that slides read as two movements.
 * Beside the list (tablet, turned phone) there is no stack transition, so the
 * chat comes in here. It plays when it MOUNTS, never on a re-render.
 */
export function ChatPushIn(props: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const inPanel = useInSidePanel();
  if (!inPanel) return <View style={{ flex: 1 }}>{props.children}</View>;
  return (
    <Animated.View style={{ flex: 1 }} entering={reduced ? undefined : PANEL_IN}>
      {props.children}
    </Animated.View>
  );
}

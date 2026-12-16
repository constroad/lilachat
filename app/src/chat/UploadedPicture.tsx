import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { MOTION_CURVES, motionDuration, uploadVisual } from '@lilachat/shared';

const decelerate = Easing.bezier(...MOTION_CURVES.decelerate);

/** The pictures drawn while uploading, and how far they got: once sent, theirs starts from that look. */
const goingUp = new Map<string, number>();

/**
 * A picture I sent keeps the file it was drawn with while it went up, for as
 * long as its row is on screen: going to the server's copy loaded it again and
 * it blinked. `drop` if that file is gone.
 */
export function useSteadyUri(clientKey: string | undefined, uri: string | undefined, pending: boolean): { uri: string | undefined; drop: () => void } {
  const kept = useRef<{ clientKey: string | undefined; uri: string | undefined } | null>(null);
  const [, redraw] = useState(0);
  if (pending) kept.current = { clientKey, uri };
  else if (kept.current && kept.current.clientKey !== clientKey) kept.current = null;
  const drop = () => {
    if (!kept.current) return;
    kept.current = null;
    redraw((times) => times + 1);
  };
  return { uri: kept.current?.uri ?? uri, drop };
}

type State = 'sending' | 'failed' | 'sent';

/**
 * A picture of mine as it goes (CHAT-MOTION d): half there and a little
 * smaller while it uploads, clearer as it climbs, and growing to its full size
 * when the server has it. It is the same view before and after; if the list
 * mounts the row again in between, the look is found by `clientKey`. Any other
 * picture is drawn at rest.
 */
export function UploadedPicture(props: { clientKey: string | undefined; state: State; ratio?: number; children: ReactNode }) {
  const { clientKey, state, ratio = 0 } = props;
  const reduced = useReducedMotion();
  const [{ first, framed }] = useState(() => {
    const reached = clientKey ? goingUp.get(clientKey) : undefined;
    if (state !== 'sent') return { first: uploadVisual(state, ratio), framed: true };
    return reached === undefined ? { first: uploadVisual('sent', 1), framed: false } : { first: uploadVisual('sending', reached), framed: true };
  });
  const opacity = useSharedValue(first.opacity);
  const scale = useSharedValue(first.scale);
  useEffect(() => {
    if (clientKey) {
      if (state === 'sent') goingUp.delete(clientKey);
      else goingUp.set(clientKey, ratio);
    }
    const look = uploadVisual(state, ratio);
    const timing = { duration: motionDuration('pictureSettle', reduced), easing: decelerate };
    opacity.value = withTiming(look.opacity, timing);
    scale.value = withTiming(look.scale, timing);
  }, [clientKey, state, ratio, reduced, opacity, scale]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return (
    // Grey behind a half-there picture and while it is decoded: the bubble's own color read as a solid block.
    <View className={framed ? 'bg-surface' : ''}>
      {framed ? <View className="absolute inset-0 bg-outline/20" /> : null}
      <Animated.View style={style}>{props.children}</Animated.View>
    </View>
  );
}

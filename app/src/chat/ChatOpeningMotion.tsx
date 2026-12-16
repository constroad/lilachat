import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Animated, { Easing, Keyframe, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { CHAT_PUSH, ONE_UI_EASE, RISE, nextRisePhase, riseDelaysAtOpen, risesOnMount, type RisePhase } from './chatMotion';

const EASE = Easing.bezier(...ONE_UI_EASE);

/** Opening a chat (CHAT-MOTION a): 12 dp below and transparent, to its place, decelerating. */
const PUSH_IN = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: CHAT_PUSH.rise }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.bezier(...CHAT_PUSH.curve) },
}).duration(CHAT_PUSH.durationMs);

/**
 * The chat's content as it opens (José 15/12): it rises into place while it
 * fades in. It plays when it MOUNTS (a chat that opens, or another
 * chat in the tablet's panel), never on a re-render; with reduced motion, still.
 */
export function ChatPushIn(props: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View style={{ flex: 1 }} entering={reduced ? undefined : PUSH_IN}>
      {props.children}
    </Animated.View>
  );
}

type RiseOnOpenState = { phase: { current: RisePhase }; delays: { current: ReadonlyMap<string, number> }; go: SharedValue<number> };

const RiseOnOpenContext = createContext<RiseOnOpenState | null>(null);

/**
 * The opening of the conversation (`chatMotion.ts`): the cells on screen
 * when the list shows rise one after the other. The list is placed out of
 * sight first, so the rise starts when it shows (`revealed`), not at mount.
 */
export function useRiseOnOpen(params: { keys: () => readonly string[]; hasRows: boolean; revealed: boolean }): RiseOnOpenState | null {
  const reduced = useReducedMotion();
  const go = useSharedValue(0);
  const phase = useRef<RisePhase>('idle');
  const delays = useRef<ReadonlyMap<string, number>>(new Map());
  // Decided during the render: the cells drawn in this same render already read it.
  const next = nextRisePhase(phase.current, params);
  if (next === 'armed' && phase.current === 'idle') delays.current = riseDelaysAtOpen(params.keys());
  phase.current = next;
  // Read from the ref, not from this render's transition: a render done twice (StrictMode) still starts it.
  // Setting 1 again replays nothing (`RisingCell` reacts to the change only).
  useEffect(() => {
    if (phase.current === 'go') go.value = 1;
  }, [params.revealed, go]);
  const state = useMemo(() => ({ phase, delays, go }), [go]);
  return reduced ? null : state;
}

export const RiseOnOpenProvider = RiseOnOpenContext.Provider;

/**
 * One cell of the list. Whether it rises is decided when it mounts and kept:
 * a recycled cell never switches between a wrapper and none (that would
 * remount its bubble). A recycled one ends at rest.
 */
export function RiseOnOpen(props: { cellKey: string; children: ReactNode }) {
  const rise = useContext(RiseOnOpenContext);
  const [rises] = useState(() => (rise ? risesOnMount(rise.phase.current, rise.delays.current, props.cellKey) : false));
  if (!rise || !rises) return <>{props.children}</>;
  return (
    <RisingCell go={rise.go} delay={rise.delays.current.get(props.cellKey)}>
      {props.children}
    </RisingCell>
  );
}

function RisingCell(props: { go: SharedValue<number>; delay: number | undefined; children: ReactNode }) {
  const progress = useSharedValue(props.delay === undefined ? 1 : 0);
  const { delay, go } = props;
  useAnimatedReaction(
    () => go.value,
    (now, before) => {
      if (now !== 1 || before === 1) return;
      progress.value = delay === undefined ? 1 : withDelay(delay, withTiming(1, { duration: RISE.durationMs, easing: EASE }));
    },
    [delay]
  );
  const style = useAnimatedStyle(() => ({ opacity: progress.value, transform: [{ translateY: (1 - progress.value) * RISE.distance }] }));
  return <Animated.View style={style}>{props.children}</Animated.View>;
}

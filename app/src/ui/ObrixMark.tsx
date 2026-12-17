import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { LOGO, LOOP_STOPS, PIECE_SIDES, claimOpeningDraw, markFeedback, markTimeline, splashMorph, type MarkTimeline } from '@lilachat/shared';
import { useTema } from './tema';
import { MarkWaves, usePieceHop, useShake, type MarkAnswer } from './markAnswer';

const IN_OUT = Easing.inOut(Easing.ease);
const FIT = Easing.bezier(0.2, 0.9, 0.25, 1.1);
// Plain arrays: what a worklet reads is copied to the UI thread.
const APART = { at: [...LOOP_STOPS.apart.at], value: [...LOOP_STOPS.apart.value] };
const TURN = { at: [...LOOP_STOPS.turn.at], value: [...LOOP_STOPS.turn.value] };

/**
 * Android 12+'s splash draws an icon with a background inside a 160 dp circle. At that size the
 * tile's pieces land where the splash's pieces are, so the start screen continues the splash.
 */
export const SPLASH_MARK_DP = 160;

/**
 * - `draw`: the pieces come in from opposite corners and fit (sign-in).
 * - `fromSplash`: starts as Android's round splash icon and rounds into the tile, so the static
 *   icon becomes this one without a jump (the app's start).
 * - `opening`: `draw` on the first header of this app start, static on every later one.
 */
export type MarkMotion = 'none' | 'draw' | 'fromSplash' | 'opening';

/** No answer asked for: the mark of the splash and the headers. */
const REST: MarkAnswer = {};

type Props = {
  tamano: number;
  motion?: MarkMotion;
  /** While the app waits the pieces part, turn and fit again. Finite: Maestro would not settle. */
  waits?: boolean;
  /** On the way in (José 16/12): two waves once it fits, and the pieces answer the code. */
  answer?: MarkAnswer;
  testID?: string;
};

/** 0 to 1 in each turn of the wait; at rest, 0. */
function useWait(timeline: MarkTimeline, on: boolean, after: number): SharedValue<number> {
  const turn = useSharedValue(0);
  const { cycles, ms } = timeline.loop;
  useEffect(() => {
    if (!on || cycles === 0) return undefined;
    turn.value = withDelay(after, withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), cycles, false));
    return () => {
      cancelAnimation(turn);
      turn.value = 0;
    };
  }, [after, cycles, ms, on, turn]);
  return turn;
}

/** The stretch between two stops, slow at both ends, as CSS's `ease-in-out` does between its keyframes. */
function between(progress: number, stops: { at: number[]; value: number[] }): number {
  'worklet';
  const next = stops.at.findIndex((at) => at >= progress);
  if (next <= 0) return stops.value[0] ?? 0;
  const [from = 0, to = 1] = [stops.at[next - 1], stops.at[next]];
  const part = (progress - from) / (to - from);
  return interpolate(part * part * (3 - 2 * part), [0, 1], [stops.value[next - 1] ?? 0, stops.value[next] ?? 0]);
}

type PieceProps = { index: number; size: number; color: string; enters: boolean; timeline: MarkTimeline; wait: SharedValue<number>; hop: SharedValue<number> };

/** One piece on its own layer: it comes in, parts while it waits and jumps with its digit. */
function Piece({ index, size, color, enters, timeline, wait, hop }: PieceProps) {
  const fitted = useSharedValue(enters ? 0 : 1);
  const { enter, loop } = timeline;
  useEffect(() => {
    fitted.value = withTiming(1, { duration: enter.ms, easing: FIT });
  }, [enter.ms, fitted]);
  const unit = size / LOGO.viewBox;
  const away = enter.from * unit;
  const apart = loop.apartOnTile * unit;
  const side = PIECE_SIDES[index] ?? 1;
  const style = useAnimatedStyle(() => {
    const shift = side * (away * (1 - fitted.value) + apart * between(wait.value, APART));
    return { opacity: Math.min(1, fitted.value * 2), transform: [{ translateX: shift }, { translateY: shift }, { scale: hop.value }] };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={size} height={size} viewBox={`0 0 ${LOGO.viewBox} ${LOGO.viewBox}`}>
        <Path d={LOGO.pieces[index]} fill={color} />
      </Svg>
    </Animated.View>
  );
}

/** The tile: as the app's tile, or rounding from the splash's circle. */
function Tile({ size, color, fromSplash, reducedMotion }: { size: number; color: string; fromSplash: boolean; reducedMotion: boolean }) {
  const morph = splashMorph({ reducedMotion });
  const radius = useSharedValue(fromSplash ? morph.fromRadius : LOGO.tileRadius);
  useEffect(() => {
    if (fromSplash) radius.value = withTiming(morph.toRadius, { duration: morph.ms, easing: IN_OUT });
  }, [fromSplash, morph.ms, morph.toRadius, radius]);
  const unit = size / LOGO.viewBox;
  const style = useAnimatedStyle(() => ({ borderRadius: radius.value * unit }));
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color }, style]} />;
}

/**
 * The Obrix mark (José 17/12/2026, «Dos piezas»), the SAME geometry as the icon (`shared/marca.ts`) and the
 * same timeline as the web (`shared/markMotion.ts`). Static, it is what `<Logo>` draws.
 */
export function ObrixMark({ tamano, motion: asked = 'none', waits = false, answer = REST, testID }: Props) {
  const [motion] = useState<MarkMotion>(() => (asked === 'opening' ? (claimOpeningDraw() ? 'draw' : 'none') : asked));
  const { oscuro } = useTema();
  // Android's splash always shows the graphite icon, also in dark mode: the start keeps it, or it would jump.
  const tones = oscuro && motion !== 'fromSplash' ? LOGO.tonos.oscuro : LOGO.tonos.claro;
  const reducedMotion = useReducedMotion();
  const timeline = useMemo(() => markTimeline({ reducedMotion }), [reducedMotion]);
  const feedback = useMemo(() => markFeedback({ reducedMotion }), [reducedMotion]);
  const drawing = motion === 'draw' && !reducedMotion;
  const wait = useWait(timeline, waits || answer.busy === true, drawing ? timeline.drawnMs : 0);
  const shift = useShake(feedback, answer.failed);
  const hops = [usePieceHop(0, feedback, answer), usePieceHop(1, feedback, answer)] as const;
  const shaken = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }] }));
  const turned = useAnimatedStyle(() => ({ transform: [{ rotate: `${between(wait.value, TURN)}deg` }] }));
  return (
    <Animated.View style={[{ width: tamano, height: tamano }, shaken]} testID={testID} accessibilityLabel="Obrix">
      {drawing && answer !== REST ? <MarkWaves size={tamano} color={tones.accent} waves={feedback.waves} /> : null}
      <View style={StyleSheet.absoluteFill}>
        <Tile size={tamano} color={tones.tile} fromSplash={motion === 'fromSplash'} reducedMotion={reducedMotion} />
        <Animated.View style={[StyleSheet.absoluteFill, turned]}>
          <Piece index={0} size={tamano} color={tones.piece} enters={drawing} timeline={timeline} wait={wait} hop={hops[0]} />
          <Piece index={1} size={tamano} color={tones.accent} enters={drawing} timeline={timeline} wait={wait} hop={hops[1]} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

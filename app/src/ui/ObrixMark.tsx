import { useEffect, useState } from 'react';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { LOGO, MARK_STROKE, blockOutlines, claimOpeningDraw, markTimeline, splashMorph, type BlockMotion, type BlockOutline, type MarkTimeline } from '@lilachat/shared';
import { useTema } from './tema';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const OUTLINES = blockOutlines();
const SIDE = LOGO.block;
const IN_OUT = Easing.inOut(Easing.ease);
const OUT = Easing.out(Easing.ease);

/**
 * Android 12+'s splash draws an icon with a background inside a 160 dp circle. At that size the
 * tile's blocks land where the splash's blocks are, so the start screen continues the splash.
 */
export const SPLASH_MARK_DP = 160;

/**
 * - `draw`: the blocks are traced, filled, and the accent appears (sign-in).
 * - `fromSplash`: starts as Android's round splash icon and rounds into the tile, so the static
 *   icon becomes this one without a jump (the app's start).
 * - `opening`: `draw` on the first header of this app start, static on every later one.
 */
export type MarkMotion = 'none' | 'draw' | 'fromSplash' | 'opening';

type Props = {
  tamano: number;
  motion?: MarkMotion;
  /** After drawing, a short pulse that stops by itself (loading). Never `withRepeat(-1)`: Maestro would not settle. */
  pulse?: boolean;
  testID?: string;
};

/** Opacity of the whole mark: 1, then a few finite pulses after the drawing. */
function usePulse(timeline: MarkTimeline, on: boolean): SharedValue<number> {
  const opacity = useSharedValue(1);
  useEffect(() => {
    const { pulse } = timeline;
    if (!on || pulse.cycles === 0) return;
    const half = pulse.ms / 2;
    opacity.value = withDelay(pulse.delay, withRepeat(withSequence(withTiming(pulse.minOpacity, { duration: half, easing: IN_OUT }), withTiming(1, { duration: half, easing: IN_OUT })), pulse.cycles, false));
  }, [on, opacity, timeline]);
  return opacity;
}

/** One plain block: its outline traced, then its fill. */
function DrawnBlock({ at, color, outline, motion }: { at: readonly [number, number]; color: string; outline: BlockOutline; motion: BlockMotion }) {
  const traced = useSharedValue(0);
  const filled = useSharedValue(0);
  useEffect(() => {
    traced.value = withDelay(motion.drawDelay, withTiming(1, { duration: motion.drawMs, easing: IN_OUT }));
    filled.value = withDelay(motion.fillDelay, withTiming(1, { duration: motion.fillMs, easing: OUT }));
  }, [filled, motion, traced]);
  const traceProps = useAnimatedProps(() => ({ strokeDashoffset: outline.length * (1 - traced.value) }));
  const fillProps = useAnimatedProps(() => ({ opacity: filled.value }));
  return (
    <>
      <AnimatedPath d={outline.d} fill="none" stroke={color} strokeWidth={MARK_STROKE} strokeDasharray={[outline.length, outline.length]} animatedProps={traceProps} />
      <AnimatedRect x={at[0]} y={at[1]} width={SIDE} height={SIDE} fill={color} animatedProps={fillProps} />
    </>
  );
}

/** The accent block grows from `fromScale` around its centre while it fades in. */
function DrawnAccent({ color, accent }: { color: string; accent: MarkTimeline['accent'] }) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.value = withDelay(accent.delay, withTiming(1, { duration: accent.ms, easing: OUT }));
  }, [accent, shown]);
  const [x, y] = LOGO.accentBlock;
  const props = useAnimatedProps(() => {
    const side = SIDE * (accent.fromScale + (1 - accent.fromScale) * shown.value);
    const offset = (SIDE - side) / 2;
    return { opacity: shown.value, x: x + offset, y: y + offset, width: side, height: side };
  });
  return <AnimatedRect fill={color} animatedProps={props} />;
}

/** The tile: square-cornered as the app's tile, or rounding from the splash's circle. */
function Tile({ color, fromSplash, reducedMotion }: { color: string; fromSplash: boolean; reducedMotion: boolean }) {
  const morph = splashMorph({ reducedMotion });
  const radius = useSharedValue(fromSplash ? morph.fromRadius : LOGO.tileRadius);
  useEffect(() => {
    if (fromSplash) radius.value = withTiming(morph.toRadius, { duration: morph.ms, easing: IN_OUT });
  }, [fromSplash, morph.ms, morph.toRadius, radius]);
  const props = useAnimatedProps(() => ({ rx: radius.value, ry: radius.value }));
  return <AnimatedRect width={LOGO.viewBox} height={LOGO.viewBox} fill={color} animatedProps={props} />;
}

/**
 * The Obrix mark (José 15/12/2026), the SAME geometry as the icon (`shared/marca.ts`) and the
 * same timeline as the web (`shared/markMotion.ts`). Static, it is what `<Logo>` draws.
 */
export function ObrixMark({ tamano, motion: asked = 'none', pulse = false, testID }: Props) {
  const [motion] = useState<MarkMotion>(() => (asked === 'opening' ? (claimOpeningDraw() ? 'draw' : 'none') : asked));
  const { oscuro } = useTema();
  // Android's splash always shows the graphite icon, also in dark mode: the start keeps it, or it would jump.
  const tones = oscuro && motion !== 'fromSplash' ? LOGO.tonos.oscuro : LOGO.tonos.claro;
  const reducedMotion = useReducedMotion();
  const timeline = markTimeline({ reducedMotion: reducedMotion || motion === 'none' });
  const opacity = usePulse(timeline, pulse);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const drawing = motion === 'draw' && !reducedMotion;
  return (
    <Animated.View style={[{ width: tamano, height: tamano }, style]} testID={testID}>
      <Svg width={tamano} height={tamano} viewBox={`0 0 ${LOGO.viewBox} ${LOGO.viewBox}`} accessibilityLabel="Obrix">
        <Tile color={tones.tile} fromSplash={motion === 'fromSplash'} reducedMotion={reducedMotion} />
        {LOGO.blocks.map((at, index) =>
          drawing ? (
            <DrawnBlock key={at.join('-')} at={at} color={tones.block} outline={OUTLINES[index]!} motion={timeline.blocks[index]!} />
          ) : (
            <Rect key={at.join('-')} x={at[0]} y={at[1]} width={SIDE} height={SIDE} fill={tones.block} />
          )
        )}
        {drawing ? <DrawnAccent color={tones.accent} accent={timeline.accent} /> : <Rect x={LOGO.accentBlock[0]} y={LOGO.accentBlock[1]} width={SIDE} height={SIDE} fill={tones.accent} />}
      </Svg>
    </Animated.View>
  );
}

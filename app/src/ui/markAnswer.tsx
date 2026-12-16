import { useEffect, useMemo, useRef } from 'react';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { LOGO, hopBlockOf, type MarkFeedback, type MarkWave } from '@lilachat/shared';

/**
 * How the mark answers on the way in (José 16/12, `shared/markMotion.ts`): a block per digit, the
 * blocks as the loading sign, a shake on a wrong code. Everything ends by itself or with the request.
 */
export type MarkAnswer = { digits?: number; busy?: boolean; failed?: boolean };

const IN_OUT = Easing.inOut(Easing.ease);
const OUT = Easing.out(Easing.ease);
/** In the cycle of «busy» a block goes down, comes back and waits for the others (prototype `ob-run`). */
const BUSY_DOWN = 0.3;

export type BlockBeat = { scale: SharedValue<number>; opacity: SharedValue<number> };

/** The beat of block `index` (3 is the accent): 1 at rest. */
export function useBlockBeat(index: number, feedback: MarkFeedback, { digits = 0, busy = false }: MarkAnswer): BlockBeat {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const before = useRef(digits);
  const { hop, busy: run } = feedback;

  useEffect(() => {
    const hopped = hopBlockOf({ before: before.current, digits });
    before.current = digits;
    if (hopped !== index || hop.ms === 0) return;
    scale.value = withSequence(withTiming(hop.scale, { duration: hop.ms * 0.4, easing: OUT }), withTiming(1, { duration: hop.ms * 0.6, easing: OUT }));
  }, [digits, hop, index, scale]);

  useEffect(() => {
    if (!busy || run.cycles === 0) return undefined;
    const cycle = (low: number) =>
      withDelay(
        run.delays[index] ?? 0,
        withRepeat(
          withSequence(
            withTiming(low, { duration: run.ms * BUSY_DOWN, easing: IN_OUT }),
            withTiming(1, { duration: run.ms * BUSY_DOWN, easing: IN_OUT }),
            withTiming(1, { duration: run.ms * (1 - BUSY_DOWN * 2) })
          ),
          run.cycles,
          false
        )
      );
    scale.value = cycle(run.minScale);
    opacity.value = cycle(run.minOpacity);
    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      scale.value = withTiming(1, { duration: run.ms * BUSY_DOWN });
      opacity.value = withTiming(1, { duration: run.ms * BUSY_DOWN });
    };
  }, [busy, index, opacity, run, scale]);

  return useMemo(() => ({ scale, opacity }), [scale, opacity]);
}

/** Side to side once when a code is refused. */
export function useShake(feedback: MarkFeedback, failed = false): SharedValue<number> {
  const shift = useSharedValue(0);
  const { shake } = feedback;
  useEffect(() => {
    if (!failed || shake.ms === 0) return;
    const step = shake.ms / shake.offsets.length;
    shift.value = withSequence(...(shake.offsets.map((offset) => withTiming(offset, { duration: step, easing: IN_OUT })) as [number, ...number[]]));
  }, [failed, shake, shift]);
  return shift;
}

function Wave({ size, color, wave }: { size: number; color: string; wave: MarkWave }) {
  const gone = useSharedValue(0);
  useEffect(() => {
    gone.value = withDelay(wave.delay, withTiming(1, { duration: wave.ms, easing: OUT }));
  }, [gone, wave.delay, wave.ms]);
  const style = useAnimatedStyle(() => ({
    opacity: gone.value === 0 ? 0 : wave.opacity * (1 - gone.value),
    transform: [{ scale: wave.fromScale + (wave.toScale - wave.fromScale) * gone.value }],
  }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: (size * LOGO.tileRadius) / LOGO.viewBox, borderWidth: 2, borderColor: color }, style]} />;
}

/** The waves that leave the tile once it is drawn. */
export function MarkWaves({ size, color, waves }: { size: number; color: string; waves: readonly MarkWave[] }) {
  return (
    <>
      {waves.map((wave) => (
        <Wave key={wave.delay} size={size} color={color} wave={wave} />
      ))}
    </>
  );
}

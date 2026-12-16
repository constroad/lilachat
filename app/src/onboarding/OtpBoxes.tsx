import { useEffect, type RefObject } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { markFeedback, SIGN_IN_CODE_LENGTH } from '@lilachat/shared';

const OUT = Easing.out(Easing.ease);
/** Room for the digit that starts a new code over a refused one (`typedCode`). */
const TYPED_MAX = SIGN_IN_CODE_LENGTH * 2;

/**
 * Six boxes, as the design draws them. One input with letter-spacing looks alike from afar but does not
 * show which digit comes next. The real input is invisible and takes the keyboard; the boxes only draw it.
 */
export function OtpBoxes(props: { code: string; inputRef: RefObject<TextInput | null>; refused?: boolean; accepted?: boolean; onChange: (next: string) => void }) {
  const { code, inputRef } = props;
  const openKeyboard = () => {
    // After Android's back the input still has the focus and `focus()` alone does nothing.
    if (!Keyboard.isVisible()) inputRef.current?.blur();
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  return (
    <View>
      <Pressable testID="cajas-otp" accessibilityRole="button" accessibilityLabel={`Código de ${SIGN_IN_CODE_LENGTH} dígitos`} onPress={openKeyboard} className="flex-row gap-2 pt-2.5">
        {Array.from({ length: SIGN_IN_CODE_LENGTH }, (_unused, index) => (
          <Cell key={index} index={index} digit={code[index] ?? ''} next={index === code.length} refused={Boolean(props.refused)} accepted={Boolean(props.accepted)} />
        ))}
      </Pressable>
      <TextInput
        ref={inputRef}
        testID="input-otp"
        accessibilityLabel="Código"
        className="absolute h-px w-px opacity-0"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        autoFocus
        maxLength={TYPED_MAX}
        value={code}
        onChangeText={props.onChange}
      />
    </View>
  );
}

function Cell({ index, digit, next, refused, accepted }: { index: number; digit: string; next: boolean; refused: boolean; accepted: boolean }) {
  const { cells } = markFeedback({ reducedMotion: useReducedMotion() });
  const rise = useSharedValue(0);
  useEffect(() => {
    if (!accepted || cells.ms === 0) return;
    const half = cells.ms / 2;
    rise.value = withDelay(index * cells.stagger, withSequence(withTiming(-cells.rise, { duration: half, easing: OUT }), withTiming(0, { duration: half, easing: OUT })));
  }, [accepted, cells.ms, cells.rise, cells.stagger, index, rise]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: rise.value }] }));
  const ring = refused ? 'border-error' : accepted || next ? 'border-primary' : 'border-transparent';
  return (
    <Animated.View testID={`otp-caja-${index}`} style={style} className={`h-[62px] flex-1 items-center justify-center rounded-[20px] border-2 bg-surface ${ring}`}>
      <Text className="text-[26px] font-extrabold text-on-surface" style={{ fontVariant: ['tabular-nums'] }}>{digit}</Text>
    </Animated.View>
  );
}

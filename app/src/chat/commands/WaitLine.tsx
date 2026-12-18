import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { typingWordAt, WAIT_SLOW_TEXT, waitLine, type EphemeralAnswer } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { TypingOrbit, useTypingClock } from '../typing/TypingOrbit';

/** Real seconds: a tick each second while it waits; it ends when the answer comes or the screen gives up (45 s). */
function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * While an app or Lila works (José 17/12): the dots that turn, who works in Spanish and the real seconds,
 * «Lila está trabajando… 12 s»; past 20 s, that it takes longer than usual. Before, three bare dots.
 */
export function WaitLine({ answer, testID }: { answer: EphemeralAnswer; testID: string }) {
  const colors = useColores();
  const now = useNow();
  const clock = useTypingClock();
  const line = waitLine(answer, answer.since, now);
  const wordStyle = useAnimatedStyle(() => {
    const word = typingWordAt(clock.value);
    return { opacity: word.opacity, transform: [{ translateY: word.riseDp }] };
  });
  return (
    <View testID={testID} accessible accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={line.words} className="px-0.5 pb-1 pt-1">
      <View className="min-h-[28px] flex-row items-center" style={{ gap: 10 }}>
        <TypingOrbit color={colors.primary} clock={clock} />
        <Animated.View style={wordStyle} className="min-w-0 flex-1 flex-row items-baseline" >
          <Text numberOfLines={1} className="shrink text-[15px] font-medium text-primary">{line.words}</Text>
          {line.seconds ? <Text testID={`${testID}-segundos`} className="ml-1.5 text-[13px] text-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>{line.seconds}</Text> : null}
        </Animated.View>
      </View>
      {line.slow ? <Text className="mt-0.5 text-[13px] text-on-surface-variant">{WAIT_SLOW_TEXT}</Text> : null}
    </View>
  );
}

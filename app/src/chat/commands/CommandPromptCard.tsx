import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { ArrowUpRight, X } from 'lucide-react-native';
import type { CommandPrompt } from '@lilachat/shared';
import { useColores } from '../../ui/tema';

/**
 * The command already chosen, as José approved it (18/12, prototype «Panel de /obrix»): ONE quiet card. A line with
 * who answers and that only I see it, a × that clears the command, and the questions as plain rows, one tap away.
 * No sparkle tile, no pills; it rises 6 px in 180 ms and nothing else moves.
 */
export function CommandPromptCard(props: { prompt: CommandPrompt | null; onWrite: (text: string) => void }) {
  const colors = useColores();
  const { prompt } = props;
  const rise = useRef(new Animated.Value(0)).current;
  const shown = Boolean(prompt);
  useEffect(() => {
    if (!shown) return;
    rise.setValue(0);
    Animated.timing(rise, { toValue: 1, duration: 180, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }).start();
  }, [shown, rise]);
  if (!prompt) return null;
  return (
    <Animated.View testID="comando-elegido" className="mx-2.5 mb-2 overflow-hidden rounded-[20px] border border-outline/10 bg-surface" style={{ elevation: 3, opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
      <View className="min-h-[44px] flex-row items-center gap-2 py-1.5 pl-3.5 pr-1">
        <View className="h-[22px] w-[22px] items-center justify-center rounded-[7px] bg-on-surface"><View className="h-[9px] w-[9px] rounded-[3px] border-2 border-background" /></View>
        <Text className="text-[14px] font-bold text-on-surface">{prompt.title}</Text>
        <Text numberOfLines={1} className="min-w-0 flex-1 text-[12px] text-on-surface-variant">{prompt.line}</Text>
        <Pressable testID="btn-cerrar-comando" accessibilityRole="button" accessibilityLabel="Cerrar" onPress={() => props.onWrite('')} className="h-11 w-11 items-center justify-center"><X size={18} color={colors['on-surface-variant']} /></Pressable>
      </View>
      {prompt.questions.length ? (
        <View className="border-t border-outline/10 py-1">
          {prompt.questions.map((question, index) => (
            <Pressable key={question} testID={`pregunta-${index}`} accessibilityRole="button" onPress={() => props.onWrite(`/${prompt.command} ${question}`)} android_ripple={{ color: colors.outline }} className="min-h-[48px] flex-row items-center gap-3 px-4">
              <Text className="flex-1 text-[15px] font-medium text-on-surface">{question}</Text>
              <ArrowUpRight size={16} color={colors['on-surface-variant']} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

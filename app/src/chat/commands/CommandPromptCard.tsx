import { Pressable, ScrollView, Text, View } from 'react-native';
import { Slash, Sparkles } from 'lucide-react-native';
import type { CommandPrompt } from '@lilachat/shared';
import { useColores } from '../../ui/tema';

/** The command already chosen (prototype `comandos`): what it does, that only I see the answer, and Lila's questions one tap away. */
export function CommandPromptCard(props: { prompt: CommandPrompt | null; onWrite: (text: string) => void }) {
  const colors = useColores();
  const { prompt } = props;
  if (!prompt) return null;
  const Icon = prompt.questions.length ? Sparkles : Slash;
  return (
    <View testID="comando-elegido" className="mb-2" style={{ gap: 8 }}>
      <View className="mx-2.5 flex-row items-center gap-3 rounded-[26px] bg-surface px-4 py-3.5" style={{ elevation: 4 }}>
        <View className="h-10 w-10 items-center justify-center rounded-[14px] bg-on-surface"><Icon size={20} color={colors.background} /></View>
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[16px] font-bold text-on-surface">{prompt.title}</Text>
          <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{prompt.line}</Text>
        </View>
      </View>
      {prompt.questions.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 8, paddingHorizontal: 10 }}>
          {prompt.questions.map((question, index) => (
            <Pressable key={question} testID={`pregunta-${index}`} accessibilityRole="button" onPress={() => props.onWrite(`/${prompt.command} ${question}`)} android_ripple={{ color: colors.outline }} className="min-h-[44px] justify-center overflow-hidden rounded-full bg-surface px-4">
              <Text className="text-[14px] font-bold text-on-surface">{question}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

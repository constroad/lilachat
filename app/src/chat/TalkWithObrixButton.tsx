import { Pressable, Text, View } from 'react-native';
import { AudioLines } from 'lucide-react-native';
import { TALK_ROW_NAME } from '@lilachat/shared';
import { useColores } from '../ui/tema';

/**
 * «Hablar con Obrix» in the person's own chat (José 18/12): a pill over the bar, the look of «Registrar con Obrix»
 * (`bg-badge`, the brand's accent). It opens the same talk the ⚡ row opened.
 */
export function TalkWithObrixButton({ onPress }: { onPress: () => void }) {
  const colors = useColores();
  return (
    <View className="items-center pt-1.5">
      <Pressable testID="hablar-con-obrix" accessibilityRole="button" accessibilityLabel={TALK_ROW_NAME} onPress={onPress} className="min-h-[44px] flex-row items-center gap-2.5 rounded-[22px] bg-badge px-5 shadow-sm">
        <AudioLines size={20} color={colors['on-badge']} />
        <Text className="text-[15px] font-extrabold text-on-badge">{TALK_ROW_NAME}</Text>
      </Pressable>
    </View>
  );
}

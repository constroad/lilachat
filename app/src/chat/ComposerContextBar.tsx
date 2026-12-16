import { Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useColores } from '../ui/tema';

/**
 * What the writing bar is about to do, over it: «Editando mensaje» or
 * «Respondiendo» with the quoted text and its ✕. One UI (15/12): a rounded
 * surface card over the chat, like the pill under it. Out of `Composer`,
 * which passed 600 lines.
 */
export function ComposerContextBar(props: { testID: string; title: string; text: string; cancelTestID: string; cancelLabel: string; onCancel: () => void }) {
  const colores = useColores();
  return (
    <View testID={props.testID} className="mx-2.5 mb-1.5 flex-row items-center gap-2 rounded-[20px] bg-surface pl-3 shadow-sm">
      <View className="my-2 w-1 self-stretch rounded-full bg-primary" />
      <View className="min-w-0 flex-1 py-1.5">
        <Text className="text-[12px] font-bold text-primary">{props.title}</Text>
        <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>
          {props.text}
        </Text>
      </View>
      <Pressable testID={props.cancelTestID} accessibilityLabel={props.cancelLabel} onPress={props.onCancel} className="h-11 w-11 items-center justify-center">
        <X size={18} color={colores['on-surface-variant']} />
      </Pressable>
    </View>
  );
}

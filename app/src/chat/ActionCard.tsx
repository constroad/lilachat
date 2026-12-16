import { Pressable, Text } from 'react-native';
import { CARD_CLASS } from '../ui/oneUi';
import { useColores } from '../ui/tema';

/** One action alone in its card, its words centered (prototype: «Salir del canal»): what is not undone goes in red. */
export function ActionCard(props: { testID: string; label: string; danger?: boolean; disabled?: boolean; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityRole="button" disabled={props.disabled} onPress={props.onPress} android_ripple={{ color: colors.outline }} className={`mx-3 mt-3 min-h-[58px] items-center justify-center px-4 py-2 ${CARD_CLASS} ${props.disabled ? 'opacity-50' : ''}`}>
      <Text className={`text-center text-[16px] font-bold ${props.danger ? 'text-error' : 'text-primary'}`}>{props.label}</Text>
    </Pressable>
  );
}

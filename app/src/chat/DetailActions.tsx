import { Pressable, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { CARD_CLASS } from '../ui/oneUi';
import { useColores } from '../ui/tema';

export type DetailAction = { testID: string; label: string; Icon: LucideIcon; onPress: () => void };

/**
 * The chat info's quick actions, all in one card (prototype `info`). Only the
 * ones that DO something go: a button that looks normal and does not react
 * teaches that this app's buttons do not work.
 */
export function DetailActions({ actions }: { actions: readonly DetailAction[] }) {
  const colors = useColores();
  if (actions.length === 0) return null;
  return (
    <View testID="acciones-detalle" className={`mx-3 mt-[22px] flex-row py-1.5 ${CARD_CLASS}`}>
      {actions.map(({ testID, label, Icon, onPress }) => (
        <Pressable key={testID} testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} android_ripple={{ color: colors.outline, borderless: true }} className="min-h-[64px] min-w-0 flex-1 items-center justify-center gap-1.5 px-0.5">
          <Icon size={22} color={colors.primary} />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} className="text-[12px] font-bold text-on-surface">{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

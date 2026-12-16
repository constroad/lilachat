import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { X, type LucideIcon } from 'lucide-react-native';
import { useColores } from './tema';

/**
 * The pieces of a sheet of options (José 16/12, prototype `.sh-t` and `.acts`):
 * its title and a row with a plain icon in ink. The rows go inside `CardRows`,
 * on a `Sheet` with `tone="background"`.
 */
export function SheetTitle(props: { children: ReactNode; onClose?: () => void; closeTestID?: string }) {
  const colors = useColores();
  return (
    <View className="min-h-[44px] flex-row items-center px-2 pb-1.5">
      <Text className="min-w-0 flex-1 text-[18px] font-extrabold text-on-surface">{props.children}</Text>
      {props.onClose ? (
        <Pressable testID={props.closeTestID} accessibilityLabel="Cerrar" onPress={props.onClose} android_ripple={{ color: colors.outline, borderless: true, radius: 22 }} className="-mr-2 h-11 w-11 items-center justify-center">
          <X size={20} color={colors['on-surface-variant']} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The icon sits in a logo's 40 dp, so the text starts where the line of `CardRows` does. */
export function SheetRow(props: { testID: string; Icon: LucideIcon; label: string; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} onPress={props.onPress} android_ripple={{ color: colors.outline }} className="min-h-[54px] flex-row items-center gap-4 px-4 py-2">
      <View className="w-10 items-center">
        <props.Icon size={22} color={colors['on-surface']} />
      </View>
      <Text className="min-w-0 flex-1 text-[16px] font-semibold text-on-surface">{props.label}</Text>
    </Pressable>
  );
}

/** A row still loading: the place of a logo and of its name. */
export function SheetRowSkeleton() {
  return (
    <View className="min-h-[60px] flex-row items-center gap-4 px-4">
      <View className="h-10 w-10 rounded-xl bg-surface-variant" />
      <View className="h-4 w-1/2 rounded-full bg-surface-variant" />
    </View>
  );
}

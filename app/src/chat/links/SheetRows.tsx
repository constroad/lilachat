import { Children, Fragment, useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { MAX_CATEGORY_NAME } from '@lilachat/shared';
import { useColores } from '../../ui/tema';

const ICON = 21;

/** A sheet's rows in their card (prototype `.acts`): 52 high with a fine line between them. */
export function SheetCard({ children }: { children: ReactNode }) {
  return (
    <View className="overflow-hidden rounded-[22px] bg-surface">
      {Children.toArray(children).map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? <View className="h-px bg-outline/10" /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

type RowProps = { testID: string; label: string; Icon: LucideIcon; onPress: () => void; /** The current one: its icon filled. */ filled?: boolean; accent?: boolean; disabled?: boolean; trailing?: ReactNode };

export function SheetRow({ testID, label, Icon, onPress, filled, accent, disabled, trailing }: RowProps) {
  const colors = useColores();
  const ink = accent ? colors.primary : colors['on-surface'];
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected: Boolean(filled), disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress} android_ripple={{ color: colors.outline }} className={`min-h-[52px] flex-row items-center gap-3.5 px-[18px] ${disabled ? 'opacity-50' : ''}`}>
      <Icon size={ICON} color={ink} fill={filled ? ink : 'transparent'} />
      <Text numberOfLines={1} className={`min-w-0 flex-1 text-[15px] font-semibold ${accent ? 'text-primary' : 'text-on-surface'}`}>{label}</Text>
      {trailing}
    </Pressable>
  );
}

/** A name and its button, for a new category or another name for one. `check` says why it cannot be saved. */
export function NameRow({ testID, initial = '', action, check, onSave, placeholder = 'Nombre de la categoría', maxLength = MAX_CATEGORY_NAME }: { testID: string; initial?: string; action: string; check: (name: string) => string | null; onSave: (name: string) => Promise<string | null>; placeholder?: string; maxLength?: number }) {
  const colors = useColores();
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const local = check(name);
    if (local) return setProblem(local);
    setBusy(true);
    const failure = await onSave(name);
    setBusy(false);
    setProblem(failure ?? '');
  };
  return (
    <View>
      <View className="min-h-[52px] flex-row items-center pl-[18px] pr-1.5">
        <TextInput testID={testID} autoFocus value={name} onChangeText={setName} onSubmitEditing={() => void save()} maxLength={maxLength} placeholder={placeholder} placeholderTextColor={colors['on-surface-variant']} className="min-h-[52px] min-w-0 flex-1 text-[15px] text-on-surface" />
        <Pressable testID={`${testID}-guardar`} accessibilityRole="button" disabled={busy} onPress={() => void save()} className={`min-h-[48px] justify-center px-3 ${busy ? 'opacity-50' : ''}`}>
          <Text className="text-[15px] font-bold text-primary">{action}</Text>
        </Pressable>
      </View>
      {problem ? <Text testID={`${testID}-problema`} className="px-[18px] pb-3 text-[13px] text-error">{problem}</Text> : null}
    </View>
  );
}

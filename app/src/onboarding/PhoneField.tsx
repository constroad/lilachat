import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { CircleCheck } from 'lucide-react-native';
import { COUNTRY_PREFIX, groupedPhone, phoneGhost, typedPeruPhone } from '@lilachat/shared';
import { useTellFocus } from '../ui/form/useFocusedField';
import { useColores } from '../ui/tema';

const FIGURES = { fontSize: 24, fontVariant: ['tabular-nums' as const], letterSpacing: 0 };
/** «+51 902 049 935» pasted whole. */
const TYPED_MAX = 20;

/**
 * The number, big and by threes, with the zeros that are left drawn after it (José 16/12, prototype
 * `.tel`). The prefix is fixed, not a picker: the service only takes Peruvian mobiles, and a picker that
 * refuses every other country promises what it cannot keep.
 */
export function PhoneField(props: { digits: string; valid: boolean; onChange: (digits: string) => void; onSubmit: () => void }) {
  const colors = useColores();
  const tellFocus = useTellFocus();
  const [focused, setFocused] = useState(false);
  return (
    <View className={`min-h-[72px] flex-row items-center gap-3.5 rounded-[26px] border-2 bg-surface px-4 ${focused ? 'border-primary' : 'border-transparent'}`}>
      <Text className="text-[17px] font-bold text-on-surface">{`🇵🇪 ${COUNTRY_PREFIX}`}</Text>
      <View className="h-9 w-px bg-outline/20" />
      <View className="min-w-0 flex-1 justify-center">
        <Text allowFontScaling={false} numberOfLines={1} importantForAccessibility="no" className="absolute font-bold text-on-surface-variant/40" style={FIGURES}>
          <Text className="text-transparent">{groupedPhone(props.digits)}</Text>
          {phoneGhost(props.digits)}
        </Text>
        <TextInput
          testID="input-telefono"
          accessibilityLabel="Número de teléfono"
          autoFocus
          allowFontScaling={false}
          keyboardType="phone-pad"
          autoComplete="tel"
          returnKeyType="go"
          maxLength={TYPED_MAX}
          value={groupedPhone(props.digits)}
          onChangeText={(text) => props.onChange(typedPeruPhone(text))}
          onSubmitEditing={props.onSubmit}
          onFocus={() => {
            setFocused(true);
            tellFocus();
          }}
          onBlur={() => setFocused(false)}
          className="min-h-[60px] p-0 font-bold text-on-surface"
          style={FIGURES}
        />
      </View>
      {props.valid ? <CircleCheck testID="telefono-valido" size={24} color={colors.surface} fill={colors.primary} /> : null}
    </View>
  );
}

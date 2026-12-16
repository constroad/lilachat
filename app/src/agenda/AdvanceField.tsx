import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { advanceChips, advanceShort, advanceToMinutes, ADVANCE_FULL_TEXT, ADVANCE_INVALID_TEXT, MAX_ADVANCES, toggleAdvance, type AdvanceUnit } from '@lilachat/shared';
import { ChoicePills, TextLink } from '../ui/form/FormActions';
import { useTellFocus } from '../ui/form/useFocusedField';
import { useColores } from '../ui/tema';

const UNITS: { key: AdvanceUnit; label: string; testID: string }[] = [
  { key: 'min', label: 'min', testID: 'aviso-otro-unidad-min' },
  { key: 'h', label: 'horas', testID: 'aviso-otro-unidad-h' },
  { key: 'dia', label: 'días', testID: 'aviso-otro-unidad-dia' },
];
/** «Otro» among the minutes: no advance is worth it. */
const OTHER = -1;

type AdvanceProps = { value: number[]; onChange: (next: number[]) => void; /** A task only rings before: its field does not promise the hour. */ ringsAtHour?: boolean };

/**
 * «Avisar antes» of a reminder (José 25/10; prototype `.pills`, 16/12): the usual advances — several
 * can be on at once — and «Otro» for a custom amount. The same as the web's (`AdvanceFieldWeb`); the
 * rules live in `reminderAdvance` (shared, tested).
 */
export function AdvanceField(props: AdvanceProps) {
  const { value, onChange } = props;
  const [custom, setCustom] = useState(false);
  return (
    <View className="gap-3">
      <ChoicePills
        choices={[...advanceChips(value).map((minutes) => ({ key: minutes, label: advanceShort(minutes), testID: `aviso-${minutes}` })), { key: OTHER, label: 'Otro', testID: 'aviso-otro' }]}
        selected={custom ? [...value, OTHER] : value}
        onPress={(minutes) => (minutes === OTHER ? setCustom((before) => !before) : onChange(toggleAdvance(value, minutes)))}
      />
      {custom ? <CustomAdvance value={value} onChange={onChange} onDone={() => setCustom(false)} /> : null}
      {props.ringsAtHour === false ? null : <Text className="text-[13px] text-on-surface-variant">{value.length === 0 ? 'Sin aviso previo: solo suena a la hora.' : 'Suena antes y también a la hora.'}</Text>}
    </View>
  );
}

function CustomAdvance({ value, onChange, onDone }: AdvanceProps & { onDone: () => void }) {
  const colors = useColores();
  const tellFocus = useTellFocus();
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState<AdvanceUnit>('min');
  const [error, setError] = useState('');
  const add = () => {
    const minutes = advanceToMinutes(Number(amount), unit);
    if (minutes === null || amount.trim() === '') return setError(ADVANCE_INVALID_TEXT);
    if (value.length >= MAX_ADVANCES && !value.includes(minutes)) return setError(ADVANCE_FULL_TEXT);
    if (!value.includes(minutes)) onChange(toggleAdvance(value, minutes));
    onDone();
  };
  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap items-center gap-2">
        <TextInput
          testID="aviso-otro-cantidad"
          value={amount}
          onChangeText={(text) => {
            setAmount(text.replace(/\D/g, ''));
            setError('');
          }}
          onFocus={tellFocus}
          autoFocus
          keyboardType="number-pad"
          placeholder="30"
          placeholderTextColor={colors['on-surface-variant']}
          accessibilityLabel="Cantidad de tiempo antes"
          className="h-11 w-16 rounded-full bg-background px-3 text-center text-[16px] font-bold text-on-surface"
        />
        <ChoicePills choices={UNITS} selected={[unit]} tone="tint" onPress={setUnit} />
        <TextLink testID="aviso-otro-agregar" label="Agregar" tone="accent" onPress={add} />
      </View>
      {error ? <Text testID="aviso-error" accessibilityLiveRegion="polite" className="text-[13px] font-bold text-error">{error}</Text> : null}
    </View>
  );
}

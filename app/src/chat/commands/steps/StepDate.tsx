import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Pencil } from 'lucide-react-native';
import { combinarFecha, fieldText, formatFormDate, parseFormDate, type FormField } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';

type DateDefinition = Extract<FormField, { kind: 'date' }>;

/** The system's picker behind any button; a day with its hour asks for one and then the other. */
export function useStepDate(field: DateDefinition, value: unknown, onChange: (value: string) => void): { open: () => void; picker: ReactNode } {
  const [asking, setAsking] = useState<'date' | 'time' | null>(null);
  const [day, setDay] = useState<Date | null>(null);
  const current = day ?? parseFormDate(value, field.mode) ?? new Date();
  const picked = (event: DateTimePickerEvent, chosen?: Date) => {
    const part = asking;
    setAsking(null);
    if (event.type !== 'set' || !chosen || !part) return setDay(null);
    const next = field.mode === 'date-time' ? combinarFecha(current, chosen, part) : chosen;
    if (field.mode === 'date-time' && part === 'date') {
      setDay(next);
      return setAsking('time');
    }
    setDay(null);
    onChange(formatFormDate(next, field.mode));
  };
  return { open: () => setAsking(field.mode === 'time' ? 'time' : 'date'), picker: asking ? <DateTimePicker key={asking} value={current} mode={asking} is24Hour onChange={picked} /> : null };
}

export function StepDate(props: { field: DateDefinition; value: unknown; /** Inside a card that already has its label. */ plain?: boolean; onChange: (value: string) => void }) {
  const colors = useColores();
  const date = useStepDate(props.field, props.value, props.onChange);
  const text = fieldText(props.field, props.value, { now: new Date(), files: {} });
  return (
    <View>
      <Pressable testID={`campo-${props.field.name}`} accessibilityRole="button" accessibilityLabel={`${props.field.label}: ${text || 'elegir'}`} onPress={date.open} className={`flex-row items-center gap-2 ${props.plain ? 'min-h-[44px]' : 'min-h-[84px] rounded-[26px] bg-surface px-5'}`}>
        <Text className={`flex-1 text-[19px] font-semibold ${text ? 'text-on-surface' : 'text-on-surface-variant'}`}>{text || 'Elegir el día'}</Text>
        <Pencil size={20} color={colors['on-surface-variant']} />
      </Pressable>
      {date.picker}
    </View>
  );
}

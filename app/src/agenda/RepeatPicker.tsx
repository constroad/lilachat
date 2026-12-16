import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CalendarSync, Minus, Plus, type LucideIcon } from 'lucide-react-native';
import { chooseRecurrence, describeRepeat, ETIQUETA_DE_REPETICION, formatClock, limaMonthDay, RECURRENCES, REPEAT_UNIT, REPEAT_WEEK, toggleRepeatDay, withEvery, type Recurrence, type RepeatRule } from '@lilachat/shared';
import { ChoicePills } from '../ui/form/FormActions';
import { FormRow } from '../ui/form/FormCard';
import { useColores } from '../ui/tema';

type RepeatProps = { recurrence: Recurrence; rule: RepeatRule | undefined; startsAt: Date; onChange: (recurrence: Recurrence, rule: RepeatRule | undefined) => void };

/**
 * «Repetir» of a reminder, a row (pending 65; prototype `precord`, 16/12): a tap offers once, daily,
 * weekly or monthly. With «Semanal» the days come out under it, with «Mensual» its day or the last
 * one, then every N, and the sentence that says it.
 */
export function RepeatPicker(props: RepeatProps) {
  const { recurrence, rule, startsAt, onChange } = props;
  const [open, setOpen] = useState(false);
  const choose = (next: Recurrence) => {
    setOpen(false);
    onChange(next, chooseRecurrence(next, rule, startsAt));
  };
  return (
    <FormRow testID="fila-repetir" Icon={CalendarSync} title="Repetir" value={ETIQUETA_DE_REPETICION[recurrence]} accessibilityLabel={`Repetir: ${ETIQUETA_DE_REPETICION[recurrence]}`} onPress={() => setOpen((before) => !before)}>
      {open ? (
        <View className="px-4 pb-3.5">
          <ChoicePills choices={RECURRENCES.map((key) => ({ key, label: ETIQUETA_DE_REPETICION[key], testID: `recurrencia-${key}` }))} selected={[recurrence]} onPress={choose} />
        </View>
      ) : null}
      {recurrence === 'weekly' ? <WeekDays rule={rule} onChange={(next) => onChange('weekly', next)} /> : null}
      {recurrence === 'monthly' ? <MonthDay rule={rule} day={limaMonthDay(startsAt)} onChange={(next) => onChange('monthly', next)} /> : null}
      <Every {...props} />
    </FormRow>
  );
}

function WeekDays({ rule, onChange }: { rule: RepeatRule | undefined; onChange: (rule: RepeatRule) => void }) {
  return (
    <View className="flex-row justify-between px-3 pb-2">
      {REPEAT_WEEK.map(({ day, letter, name }) => {
        const on = Boolean(rule?.weekdays?.includes(day));
        const toggle = () => {
          const next = toggleRepeatDay(rule, day);
          if (next) onChange(next);
        };
        return (
          <Pressable key={day} testID={`dia-${day}`} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: on }} onPress={toggle} className="h-11 flex-1 items-center justify-center">
            <View className={`h-10 w-10 items-center justify-center rounded-full ${on ? 'bg-on-surface' : ''}`}>
              <Text className={`text-[14px] font-bold ${on ? 'text-surface' : 'text-on-surface-variant'}`} allowFontScaling={false}>{letter}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function MonthDay({ rule, day, onChange }: { rule: RepeatRule | undefined; day: number; onChange: (rule: RepeatRule) => void }) {
  const choices = [
    { value: 'same', label: `El día ${day} de cada mes` },
    { value: 'last', label: 'El último día del mes (28, 29, 30 o 31)' },
  ] as const;
  return (
    <View className="pb-1">
      {choices.map(({ value, label }) => {
        const on = (rule?.monthDay ?? 'same') === value;
        return (
          <Pressable key={value} testID={`mensual-${value}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange({ ...rule, monthDay: value, day })} className="min-h-[44px] flex-row items-center gap-3 px-4">
            <View className="w-9 items-center">
              <View className={`h-5 w-5 items-center justify-center rounded-full border-2 ${on ? 'border-primary' : 'border-outline/40'}`}>{on ? <View className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}</View>
            </View>
            <Text className="min-w-0 flex-1 text-[15px] text-on-surface">{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** «Cada 2 semanas», and the whole rule in a sentence. */
function Every({ recurrence, rule, startsAt, onChange }: RepeatProps) {
  const unit = REPEAT_UNIT[recurrence];
  if (!unit) return null;
  const every = rule?.every ?? 1;
  return (
    <View className="gap-1 px-4 pb-3.5">
      <View className="flex-row items-center gap-1">
        <Text className="min-w-0 flex-1 text-[15px] text-on-surface">{every === 1 ? `Cada ${unit[0]}` : `Cada ${every} ${unit[1]}`}</Text>
        <Step testID="cada-menos" label="Menos" Icon={Minus} onPress={() => onChange(recurrence, withEvery(rule, every - 1))} />
        <Text testID="cada-valor" className="min-w-[28px] text-center text-[16px] font-bold text-on-surface">{every}</Text>
        <Step testID="cada-mas" label="Más" Icon={Plus} onPress={() => onChange(recurrence, withEvery(rule, every + 1))} />
      </View>
      <Text testID="resumen-repetir" className="text-[13px] leading-[18px] text-on-surface-variant">{describeRepeat(recurrence, rule, formatClock(startsAt), limaMonthDay(startsAt))}</Text>
    </View>
  );
}

function Step(props: { testID: string; label: string; Icon: LucideIcon; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={props.label} onPress={props.onPress} className="h-11 w-11 items-center justify-center rounded-full bg-background">
      <props.Icon size={18} color={colors['on-surface']} />
    </Pressable>
  );
}

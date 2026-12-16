import { useState, type Ref } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { NotebookText, type LucideIcon } from 'lucide-react-native';
import { debtDayChoice, MAX_DEBT_NOTE, parseDebtMoney, type DebtCurrency } from '@lilachat/shared';
import { FormRow, FormText } from '../../ui/form/FormCard';
import { useColores } from '../../ui/tema';
import { amountFontSize, amountText, dateOfDay, dayOfDate, typedAmount } from './debtForm';
import { useOverwrite } from './useOverwrite';

/** The fields the debt forms share: the amount, big and alone, and rows with their value at the right. */
export const TABULAR = { fontVariant: ['tabular-nums' as const] };
export const CURRENCY_SIGN: Record<DebtCurrency, string> = { PEN: 'S/', USD: 'US$' };
/** Space for the cursor after the last digit. */
const CURSOR_ROOM = 14;

type FittedInputProps = Omit<TextInputProps, 'style' | 'className'> & { value: string; placeholder: string; textStyle: TextStyle; textClass: string; inputRef: Ref<TextInput> };

/** As wide as what it holds: an unseen copy of the text gives the field its width. */
function FittedInput({ textStyle, textClass, inputRef, ...input }: FittedInputProps) {
  return (
    <View className="min-h-[44px] justify-center">
      <Text style={[textStyle, { marginRight: CURSOR_ROOM, opacity: 0 }]} className={textClass} allowFontScaling={input.allowFontScaling} importantForAccessibility="no" numberOfLines={1}>{input.value || input.placeholder}</Text>
      <TextInput {...input} ref={inputRef} className={`absolute inset-0 p-0 ${textClass}`} style={textStyle} />
    </View>
  );
}

/** The big amount of the form, written over itself: the first digit replaces what came prefilled. */
export function AmountField(props: { value: string; currency: DebtCurrency; testID: string; onChange: (text: string) => void }) {
  const colors = useColores();
  const { ref, onFocus } = useOverwrite(props.value);
  const settle = () => {
    const cents = parseDebtMoney(props.value);
    if (cents) props.onChange(amountText(cents));
  };
  return (
    <Pressable accessible={false} onPress={() => ref.current?.focus()} className="min-h-[64px] flex-row items-center justify-center">
      <Text className="mr-2 text-[24px] font-extrabold text-on-surface-variant" allowFontScaling={false}>{CURRENCY_SIGN[props.currency]}</Text>
      <FittedInput
        inputRef={ref}
        testID={props.testID}
        accessibilityLabel="Monto"
        value={props.value}
        onChangeText={(text) => props.onChange(typedAmount(text))}
        onFocus={onFocus}
        onBlur={settle}
        placeholder="0"
        placeholderTextColor={colors.outline}
        keyboardType="decimal-pad"
        allowFontScaling={false}
        textClass="text-on-surface"
        textStyle={{ fontSize: amountFontSize(props.value), fontWeight: '800', ...TABULAR }}
      />
    </Pressable>
  );
}

type FieldRowProps = {
  flush: boolean;
  testID: string;
  title: string;
  prefix?: string;
  value: string;
  placeholder: string;
  keyboardType: 'decimal-pad' | 'number-pad';
  onChange: (text: string) => void;
  onBlur?: () => void;
};

/** A number written at the right of its row; a tap anywhere on the row starts it. */
export function FieldRow(props: FieldRowProps) {
  const colors = useColores();
  const [focused, setFocused] = useState(false);
  const { ref, onFocus } = useOverwrite(props.value);
  const field = (
    // The room for the cursor goes into the row's own margin, so the number ends where the other values do.
    <View className="-mr-3 flex-row items-center">
      {props.prefix ? <Text className="mr-1 text-[15px] font-bold text-primary">{props.prefix}</Text> : null}
      <FittedInput
        inputRef={ref}
        testID={props.testID}
        accessibilityLabel={props.title}
        value={props.value}
        onChangeText={props.onChange}
        onFocus={() => {
          setFocused(true);
          onFocus();
        }}
        onBlur={() => {
          setFocused(false);
          props.onBlur?.();
        }}
        placeholder={props.placeholder}
        placeholderTextColor={colors['on-surface-variant']}
        keyboardType={props.keyboardType}
        textClass="text-[15px] font-bold text-primary"
        textStyle={TABULAR}
      />
    </View>
  );
  return (
    <Pressable accessible={false} onPress={() => ref.current?.focus()}>
      <FormRow flush={props.flush} title={props.title} active={focused} right={field} />
    </Pressable>
  );
}

/** «Fecha … Hoy»: opens the phone's own calendar, from `min` on. */
export function DayRow(props: { label: string; day: string; today: string; min?: string; testID: string; Icon?: LucideIcon; flush?: boolean; onChange: (day: string) => void }) {
  const [picking, setPicking] = useState(false);
  const onPicked = (event: DateTimePickerEvent, chosen?: Date) => {
    setPicking(false);
    if (event.type === 'set' && chosen) props.onChange(dayOfDate(chosen));
  };
  return (
    <>
      <FormRow testID={props.testID} Icon={props.Icon} flush={props.flush} title={props.label} value={debtDayChoice(props.day, props.today)} onPress={() => setPicking(true)} />
      {picking ? <DateTimePicker value={dateOfDay(props.day || props.today)} minimumDate={props.min ? dateOfDay(props.min) : undefined} mode="date" onChange={onPicked} /> : null}
    </>
  );
}

export function NoteField(props: { value: string; testID: string; onChange: (text: string) => void }) {
  return <FormText Icon={NotebookText} testID={props.testID} value={props.value} onChangeText={props.onChange} placeholder="Nota (opcional)" maxLength={MAX_DEBT_NOTE} />;
}

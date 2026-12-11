import { useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Calendar } from 'lucide-react-native';
import { MAX_DEBT_NOTE, parseDebtMoney, type DebtCurrency } from '@lilachat/shared';
import { Interruptor } from '../../ui/Interruptor';
import { useColores } from '../../ui/tema';
import { amountFontSize, amountText, dateOfDay, dayChoiceLabel, dayOfDate, typedAmount } from './debtForm';
import { useOverwrite } from './useOverwrite';

/** The fields the debt screens share (designs du-02, du-04): each in its outlined box, 48 dp or more. */
export const FIELD_BOX = 'rounded-card border border-outline/25 bg-surface';
export const KICKER = 'text-[12px] font-bold uppercase tracking-wider text-on-surface-variant';
export const TABULAR = { fontVariant: ['tabular-nums' as const] };
const CURRENCY_SIGN: Record<DebtCurrency, string> = { PEN: 'S/', USD: 'US$' };
/** Space for the cursor after the last digit. */
const CURSOR_ROOM = 14;

export function ErrorText(props: { text?: string | null; testID?: string }) {
  return props.text ? <Text testID={props.testID} accessibilityLiveRegion="polite" className="mt-1.5 text-[14px] leading-5 text-error">{props.text}</Text> : null;
}

/** The big amount, written over itself: the first digit replaces what came prefilled. An unseen copy of the text gives the field its width. */
export function AmountField(props: { value: string; currency: DebtCurrency; testID: string; centered?: boolean; onChange: (text: string) => void; onFocus?: () => void }) {
  const colors = useColores();
  const { ref: input, onFocus } = useOverwrite(props.value, props.onFocus);
  const font = { fontSize: amountFontSize(props.value), fontWeight: '800' as const, ...TABULAR };
  const settle = () => {
    const cents = parseDebtMoney(props.value);
    if (cents) props.onChange(amountText(cents));
  };
  return (
    <Pressable accessible={false} onPress={() => input.current?.focus()} className={`min-h-[56px] flex-row items-center ${props.centered ? 'justify-center' : ''}`}>
      <Text style={font} className="mr-2 text-on-surface" allowFontScaling={false}>{CURRENCY_SIGN[props.currency]}</Text>
      <View className="justify-center">
        <Text style={[font, { marginRight: CURSOR_ROOM, opacity: 0 }]} allowFontScaling={false} importantForAccessibility="no" numberOfLines={1}>{props.value || '0.00'}</Text>
        <TextInput
          ref={input}
          testID={props.testID}
          accessibilityLabel="Monto"
          value={props.value}
          onChangeText={(text) => props.onChange(typedAmount(text))}
          onFocus={onFocus}
          onBlur={settle}
          placeholder="0.00"
          placeholderTextColor={colors.outline}
          keyboardType="decimal-pad"
          allowFontScaling={false}
          className="absolute inset-0 p-0 text-on-surface"
          style={font}
        />
      </View>
    </Pressable>
  );
}

/** «Fecha · Hoy, 10 dic»: opens the phone's own calendar, from `min` on. */
export function DayRow(props: { label: string; day: string; today: string; min?: string; testID: string; onChange: (day: string) => void }) {
  const colors = useColores();
  const [picking, setPicking] = useState(false);
  const onPicked = (event: DateTimePickerEvent, chosen?: Date) => {
    setPicking(false);
    if (event.type === 'set' && chosen) props.onChange(dayOfDate(chosen));
  };
  return (
    <>
      <Pressable testID={props.testID} accessibilityRole="button" onPress={() => setPicking(true)} className={`min-h-[52px] flex-row items-center gap-3 px-4 ${FIELD_BOX}`}>
        <Text className="text-[15px] text-on-surface-variant">{props.label}</Text>
        <Text className="min-w-0 flex-1 text-right text-[15px] font-semibold text-on-surface" numberOfLines={1}>{dayChoiceLabel(props.day, props.today)}</Text>
        <Calendar size={20} color={colors['on-surface-variant']} />
      </Pressable>
      {picking ? <DateTimePicker value={dateOfDay(props.day || props.today)} minimumDate={props.min ? dateOfDay(props.min) : undefined} mode="date" onChange={onPicked} /> : null}
    </>
  );
}

export function NoteField(props: { value: string; testID: string; onChange: (text: string) => void; onFocus?: () => void }) {
  const colors = useColores();
  return (
    <TextInput
      testID={props.testID}
      accessibilityLabel="Nota"
      value={props.value}
      onChangeText={props.onChange}
      onFocus={props.onFocus}
      placeholder="Nota (opcional)"
      placeholderTextColor={colors['on-surface-variant']}
      maxLength={MAX_DEBT_NOTE}
      className={`min-h-[52px] px-4 text-[15px] text-on-surface ${FIELD_BOX}`}
    />
  );
}

export function SwitchRow(props: { title: string; detail?: string; value: boolean; testID: string; onChange: (value: boolean) => void }) {
  return (
    <Pressable testID={`${props.testID}-fila`} accessibilityRole="switch" accessibilityState={{ checked: props.value }} onPress={() => props.onChange(!props.value)} className="min-h-[52px] flex-row items-center gap-3">
      <View className="min-w-0 flex-1">
        <Text className="text-[16px] font-semibold text-on-surface">{props.title}</Text>
        {props.detail ? <Text className="text-[14px] text-on-surface-variant">{props.detail}</Text> : null}
      </View>
      <Interruptor testID={props.testID} value={props.value} onValueChange={props.onChange} />
    </Pressable>
  );
}

/** The one main button of each screen, or the outlined one beside it. */
export function DebtButton(props: { label: string; testID: string; onPress: () => void; tone?: 'primary' | 'outline'; tall?: boolean; busy?: boolean; icon?: ReactNode }) {
  const primary = props.tone !== 'outline';
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(props.busy) }}
      disabled={props.busy}
      onPress={props.onPress}
      className={`flex-row items-center justify-center gap-2 rounded-card px-3 ${props.tall ? 'min-h-[56px]' : 'min-h-[48px]'} ${primary ? 'bg-primary' : 'border border-outline/30 bg-surface'} ${props.busy ? 'opacity-50' : ''}`}
    >
      {props.icon}
      <Text className={`flex-shrink text-center ${props.tall ? 'text-[16px] font-bold' : 'text-[15px] font-semibold'} ${primary ? 'text-on-primary' : 'text-on-surface'}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{props.label}</Text>
    </Pressable>
  );
}

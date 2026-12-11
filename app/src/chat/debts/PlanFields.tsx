import { Text, TextInput, View } from 'react-native';
import type { DebtCurrency, DebtDirection } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { typedAmount } from './debtForm';
import { DayRow, ErrorText, FIELD_BOX, SwitchRow, TABULAR } from './DebtFields';
import { firstDueOf, planLine, reminderHint } from './debtLabels';
import { useOverwrite } from './useOverwrite';
import type { PlanForm } from './usePlanForm';

const MAX_DAY_DIGITS = 2;

/**
 * «Pagar cada mes» with its amount, its day and the first instalment, and
 * «Recordármelo» (design du-02; the first instalment, José 11/12):
 * the same block in «Nueva deuda» and in the reminder of «Movimientos».
 */
export function PlanFields(props: { form: PlanForm; direction: DebtDirection; currency: DebtCurrency; loan: { cents: number | null; day: string }; today: string; error?: string | null; onFocus?: () => void }) {
  const { form } = props;
  const ends = form.monthly ? planLine({ direction: props.direction, loan: props.loan, plan: form.draft, today: props.today }) : null;
  return (
    <View className="gap-1">
      <SwitchRow testID="deuda-mensual" title={props.direction === 'owe' ? 'Pagar cada mes' : 'Me paga cada mes'} value={form.monthly} onChange={form.setMonthly} />
      {form.monthly ? (
        <>
          <View className="flex-row gap-2">
            <SmallField className="flex-[2]" testID="deuda-cuota" label="Cuota" prefix={props.currency === 'USD' ? 'US$' : 'S/'} value={form.amount} placeholder="0.00" keyboardType="decimal-pad" onChange={(text) => form.setAmount(typedAmount(text))} onFocus={props.onFocus} onBlur={form.settleAmount} />
            <SmallField className="flex-1" testID="deuda-dia" label="Día" value={form.dueDay} placeholder="15" keyboardType="number-pad" onChange={(text) => form.setDueDay(text.replace(/\D/g, '').slice(0, MAX_DAY_DIGITS))} onFocus={props.onFocus} />
          </View>
          <View className="mt-2">
            <DayRow label="Primera cuota" testID="deuda-primera-cuota" day={firstDueOf(form.draft, props.loan.day)} today={props.today} min={props.loan.day} onChange={form.setFirstDay} />
          </View>
          {ends ? <Text testID="deuda-termina" className="mt-1 text-[14px] text-on-surface-variant">{ends}</Text> : null}
          <ErrorText testID="deuda-error-plan" text={props.error} />
          <View className="mt-2 border-t border-outline/20 pt-2">
            <SwitchRow testID="deuda-recordar" title="Recordármelo" detail={reminderHint(form.draft.dueDay)} value={form.remind} onChange={form.setRemind} />
          </View>
        </>
      ) : null}
    </View>
  );
}

type SmallFieldProps = { className: string; testID: string; label: string; prefix?: string; value: string; placeholder: string; keyboardType: 'decimal-pad' | 'number-pad'; onChange: (text: string) => void; onFocus?: () => void; onBlur?: () => void };

function SmallField(props: SmallFieldProps) {
  const colors = useColores();
  const overwrite = useOverwrite(props.value, props.onFocus);
  return (
    <View className={`min-h-[60px] px-3 pt-2 ${FIELD_BOX} ${props.className}`}>
      <Text className="text-[13px] text-on-surface-variant">{props.label}</Text>
      <View className="flex-row items-center">
        {props.prefix ? <Text className="mr-1 text-[16px] font-semibold text-on-surface">{props.prefix}</Text> : null}
        <TextInput testID={props.testID} accessibilityLabel={props.label} value={props.value} onChangeText={props.onChange} {...overwrite} onBlur={props.onBlur} placeholder={props.placeholder} placeholderTextColor={colors.outline} keyboardType={props.keyboardType} style={TABULAR} className="min-h-[36px] min-w-0 flex-1 p-0 text-[16px] font-semibold text-on-surface" />
      </View>
    </View>
  );
}

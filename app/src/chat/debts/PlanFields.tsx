import { View } from 'react-native';
import { Bell, CalendarClock } from 'lucide-react-native';
import { debtReminderHint, type DebtCurrency, type DebtDirection } from '@lilachat/shared';
import { FormCard, FormError, FormHint, FormSwitch } from '../../ui/form/FormCard';
import { typedAmount } from './debtForm';
import { CURRENCY_SIGN, DayRow, FieldRow } from './DebtFields';
import { firstDueOf, planLine } from './debtLabels';
import type { PlanForm } from './usePlanForm';

const MAX_DAY_DIGITS = 2;

/**
 * «Pagar cada mes» with its amount, its day and the first instalment, and «Recordármelo», one row
 * each, and under them when it ends: the same card in «Nueva deuda» and in «Cuota y recordatorio».
 */
export function PlanFields(props: { form: PlanForm; direction: DebtDirection; currency: DebtCurrency; loan: { cents: number | null; day: string }; today: string; error?: string | null }) {
  const { form } = props;
  const typeDay = (text: string) => form.setDueDay(text.replace(/\D/g, '').slice(0, MAX_DAY_DIGITS));
  const rows = [
    <FieldRow key="amount" flush testID="deuda-cuota" title="Cuota" prefix={CURRENCY_SIGN[props.currency]} value={form.amount} placeholder="0.00" keyboardType="decimal-pad" onChange={(text) => form.setAmount(typedAmount(text))} onBlur={form.settleAmount} />,
    <FieldRow key="day" flush testID="deuda-dia" title="Día de pago" value={form.dueDay} placeholder="15" keyboardType="number-pad" onChange={typeDay} />,
    <DayRow key="first" flush label="Primera cuota" testID="deuda-primera-cuota" day={firstDueOf(form.draft, props.loan.day)} today={props.today} min={props.loan.day} onChange={form.setFirstDay} />,
    <FormSwitch key="remind" testID="deuda-recordar" Icon={Bell} title="Recordármelo" detail={debtReminderHint(form.draft.dueDay)} value={form.remind} onChange={form.setRemind} />,
  ];
  return (
    <View className="gap-1.5">
      <FormCard>
        <FormSwitch testID="deuda-mensual" Icon={CalendarClock} title={props.direction === 'owe' ? 'Pagar cada mes' : 'Me paga cada mes'} value={form.monthly} onChange={form.setMonthly} />
        {form.monthly ? rows : null}
      </FormCard>
      {form.monthly ? <FormHint testID="deuda-termina" align="left" text={planLine({ loan: props.loan, plan: form.draft, today: props.today })} /> : null}
      <FormError testID="deuda-error-plan" text={props.error} />
    </View>
  );
}

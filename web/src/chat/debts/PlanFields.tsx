import { Bell, CalendarClock } from 'lucide-react';
import { checkDebtPlan, debtFirstDue, debtMonthOf, debtPlanLine, debtReminderHint, parseDebtMoney, type DebtCheck, type DebtCurrency, type DebtDirection, type DebtMovement, type DebtPlan } from '@lilachat/shared';
import { FormCard, FormHint, FormSwitch } from '../../ui/form/FormCard';
import { amountText, currencySymbol, todayKey } from './debtFormat';
import { DayField, FieldRow } from './DebtFields';

/** The plan as it is typed: kept even while its switch is off, so turning it on again brings it back. */
export type PlanDraft = { monthly: boolean; amount: string; dueDay: string; /** Only once the person chose it. */ firstMonth?: string; remind: boolean };

export const draftOf = (plan: DebtPlan | undefined, remind: boolean, day: string): PlanDraft => ({
  monthly: Boolean(plan),
  amount: plan ? amountText(plan.monthlyCents) : '',
  dueDay: String(plan?.dueDay ?? Number(day.slice(8, 10))),
  firstMonth: plan?.firstMonth,
  remind,
});

/** The plan to send; `undefined` when it is not paid by the month. */
export const planOf = (draft: PlanDraft): DebtPlan | undefined => (draft.monthly ? { monthlyCents: parseDebtMoney(draft.amount) ?? 0, dueDay: Number(draft.dueDay), ...(draft.firstMonth ? { firstMonth: draft.firstMonth } : {}) } : undefined);

export function checkDraft(draft: PlanDraft): DebtCheck {
  const plan = planOf(draft);
  return plan ? checkDebtPlan(plan) : { ok: true };
}

/** «Primera cuota» as the engine counts it; empty while the day is not one. */
function firstDue(draft: PlanDraft, loanDay: string): string {
  const plan = { monthlyCents: 1, dueDay: Number(draft.dueDay), firstMonth: draft.firstMonth };
  return checkDebtPlan(plan).ok ? debtFirstDue(plan, loanDay) : '';
}

/** «Pagar cada mes» with its amount, its day, the first one (José 11/12) and the reminder that rings on it, one row each; under them, when it ends. */
export function PlanFields(props: { draft: PlanDraft; currency: DebtCurrency; direction: DebtDirection; movements: readonly DebtMovement[]; loanDay: string; onChange: (draft: PlanDraft) => void }) {
  const { draft, onChange } = props;
  const plan = planOf(draft);
  return (
    <div className="flex flex-col gap-1.5">
      <FormCard>
        <FormSwitch testId="interruptor-cuota" Icon={CalendarClock} title={props.direction === 'owe' ? 'Pagar cada mes' : 'Me paga cada mes'} value={draft.monthly} onChange={(monthly) => onChange({ ...draft, monthly })} />
        {draft.monthly ? (
          <>
            <FieldRow testId="cuota-mensual" title="Cuota" prefix={currencySymbol(props.currency)} inputMode="decimal" placeholder="0.00" value={draft.amount} onChange={(amount) => onChange({ ...draft, amount })} />
            <FieldRow testId="dia-cuota" title="Día de pago" inputMode="numeric" placeholder="15" maxLength={2} value={draft.dueDay} onChange={(dueDay) => onChange({ ...draft, dueDay: dueDay.replace(/\D/g, '') })} />
            <DayField label="Primera cuota" testId="primera-cuota" value={firstDue(draft, props.loanDay)} min={props.loanDay} onChange={(day) => onChange({ ...draft, dueDay: String(Number(day.slice(-2))), firstMonth: debtMonthOf(day) })} />
            <FormSwitch testId="interruptor-recordar" Icon={Bell} title="Recordármelo" detail={debtReminderHint(Number(draft.dueDay) || null)} value={draft.remind} onChange={(remind) => onChange({ ...draft, remind })} />
          </>
        ) : null}
      </FormCard>
      {plan ? <FormHint testId="termina-en" align="left">{debtPlanLine(props.movements, plan, todayKey())}</FormHint> : null}
    </div>
  );
}

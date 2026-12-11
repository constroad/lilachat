import { checkDebtPlan, debtFirstDue, debtMonthLabel, debtMonthOf, debtSummary, parseDebtMoney, type DebtCheck, type DebtCurrency, type DebtDirection, type DebtMovement, type DebtPlan } from '@lilachat/shared';
import { amountText, currencySymbol, todayKey } from './debtFormat';
import { DayField } from './DebtFields';
import { FIELD, SwitchRow } from './DebtParts';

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

/** «Terminas en jul 2027», when the plan and the loan already say it. */
function endLine(draft: PlanDraft, movements: readonly DebtMovement[], direction: DebtDirection): string {
  const plan = planOf(draft);
  const endsOn = plan && checkDebtPlan(plan).ok ? debtSummary({ movements: [...movements], plan }, todayKey()).endsOn : undefined;
  return endsOn ? `${direction === 'owe' ? 'Terminas' : 'Termina'} en ${debtMonthLabel(endsOn)}` : '';
}

/** «Primera cuota» as the engine counts it; empty while the day is not one. */
function firstDue(draft: PlanDraft, loanDay: string): string {
  const plan = { monthlyCents: 1, dueDay: Number(draft.dueDay), firstMonth: draft.firstMonth };
  return checkDebtPlan(plan).ok ? debtFirstDue(plan, loanDay) : '';
}

const LABEL = 'mb-1 block text-[12px] font-semibold text-on-surface-variant';

/** The instalment and its day side by side, the first one (José 11/12), and the reminder that rings on it. */
export function PlanFields(props: { draft: PlanDraft; currency: DebtCurrency; direction: DebtDirection; movements: readonly DebtMovement[]; loanDay: string; onChange: (draft: PlanDraft) => void }) {
  const { draft, onChange } = props;
  const ends = endLine(draft, props.movements, props.direction);
  return (
    <div>
      <SwitchRow label={props.direction === 'owe' ? 'Pagar cada mes' : 'Me paga cada mes'} on={draft.monthly} testId="interruptor-cuota" onChange={(monthly) => onChange({ ...draft, monthly })} />
      {draft.monthly ? (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-2.5">
            <label>
              <span className={LABEL}>Cuota</span>
              <span className={`${FIELD} flex h-12 items-center gap-1.5 px-3.5 focus-within:border-primary`}>
                <span className="shrink-0 text-on-surface-variant">{currencySymbol(props.currency)}</span>
                <input data-testid="cuota-mensual" inputMode="decimal" autoComplete="off" placeholder="0.00" value={draft.amount} onChange={(event) => onChange({ ...draft, amount: event.target.value })} className="min-w-0 flex-1 bg-transparent font-semibold tabular-nums outline-none" />
              </span>
            </label>
            <label>
              <span className={LABEL}>Día</span>
              <input data-testid="dia-cuota" inputMode="numeric" autoComplete="off" maxLength={2} value={draft.dueDay} onChange={(event) => onChange({ ...draft, dueDay: event.target.value.replace(/\D/g, '') })} className={`${FIELD} h-12 px-3.5 font-semibold tabular-nums`} />
            </label>
          </div>
          <div className="mt-2.5">
            <DayField label="Primera cuota" testId="primera-cuota" value={firstDue(draft, props.loanDay)} today={todayKey()} min={props.loanDay} onChange={(day) => onChange({ ...draft, dueDay: String(Number(day.slice(-2))), firstMonth: debtMonthOf(day) })} />
          </div>
          {ends ? <p data-testid="termina-en" className="mt-1.5 text-[13px] text-on-surface-variant">{ends}</p> : null}
          <SwitchRow label="Recordármelo" hint={draft.remind && draft.dueDay ? `El día ${Number(draft.dueDay)}, a las 9:00 a. m.` : undefined} on={draft.remind} testId="interruptor-recordar" onChange={(remind) => onChange({ ...draft, remind })} />
        </>
      ) : null}
    </div>
  );
}

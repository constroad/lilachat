import { useState } from 'react';
import { checkDebtPlan, debtMonthOf, parseDebtMoney, type DebtPlan } from '@lilachat/shared';
import { amountText } from './debtForm';
import { planOfDraft, type PlanDraft } from './debtLabels';

const DEFAULT_DUE_DAY = 15;

/** The monthly instalment being written: on or off, how much, which day and whether it rings. */
export function usePlanForm(initial: { plan?: DebtPlan; remind: boolean; monthly: boolean }) {
  const [monthly, setMonthly] = useState(initial.monthly);
  const [amount, setAmount] = useState(initial.plan ? amountText(initial.plan.monthlyCents) : '');
  const [dueDay, setDueDay] = useState(String(initial.plan?.dueDay ?? DEFAULT_DUE_DAY));
  const [firstMonth, setFirstMonth] = useState(initial.plan?.firstMonth);
  const [remind, setRemind] = useState(initial.remind);
  const draft: PlanDraft = { monthlyCents: parseDebtMoney(amount), dueDay: dueDay ? Number(dueDay) : null, ...(firstMonth ? { firstMonth } : {}) };
  /** The first instalment, chosen in the calendar: its day is the one of every month. */
  const setFirstDay = (day: string) => {
    setDueDay(String(Number(day.slice(-2))));
    setFirstMonth(debtMonthOf(day));
  };
  const settleAmount = () => {
    if (draft.monthlyCents) setAmount(amountText(draft.monthlyCents));
  };
  /** The plan ready to send, `null` without one, or what is wrong with it. */
  const check = (): { plan: DebtPlan | null } | { problem: string } => {
    if (!monthly) return { plan: null };
    const plan = planOfDraft(draft);
    const checked = checkDebtPlan(plan);
    return checked.ok ? { plan } : { problem: checked.message };
  };
  return { monthly, setMonthly, amount, setAmount, settleAmount, dueDay, setDueDay, setFirstDay, remind, setRemind, draft, check };
}

export type PlanForm = ReturnType<typeof usePlanForm>;

import { checkDebtPlan, compareDebtDays, debtChatName, debtDayLabel, debtFirstDue, debtMoney, debtMonthLabel, debtSummary, debtTimeline, type Debt, type DebtCurrency, type DebtDirection, type DebtDue, type DebtPlan, type DebtProof, type DebtSummary, type DebtTimelineRow, type ViewableFile } from '@lilachat/shared';
import type { NewChat } from '../../contacts/freshChat';

/** What the debt screens write around the engine's numbers (`shared/src/debts.ts`). PURE. */
export type DebtRow = { debt: Debt; summary: DebtSummary };

const REMINDER_HOUR = '9:00 a. m.';
const LAST_DAY = '9999-12-31';

/** «Próximo: 15 ene · S/ 600.00», or «Venció el 5 dic · S/ 600.00». */
export const dueLine = (due: DebtDue, currency: DebtCurrency, today: string): string =>
  `${due.overdue ? 'Venció el' : 'Próximo:'} ${debtDayLabel(due.day, today)} · ${debtMoney(due.cents, currency)}`;

export const debtFigures = (direction: DebtDirection): { lent: string; paid: string; left: string } =>
  direction === 'owe' ? { lent: 'Me prestó', paid: 'Pagué', left: 'Me falta' } : { lent: 'Le presté', paid: 'Me pagó', left: 'Falta' };

export const countLabel = (count: number): string => `${count} ${count === 1 ? 'deuda' : 'deudas'}`;

const rowsOf = (debts: readonly Debt[], direction: DebtDirection, today: string): DebtRow[] =>
  debts.filter((debt) => debt.direction === direction).map((debt) => ({ debt, summary: debtSummary(debt, today) }));

/** What is still open, the oldest due day first; without a plan, at the end. */
export const openDebtsFirstDue = (debts: readonly Debt[], direction: DebtDirection, today: string): DebtRow[] =>
  rowsOf(debts, direction, today)
    .filter((row) => !row.summary.settled)
    .sort((a, b) => compareDebtDays(a.summary.nextDue?.day ?? LAST_DAY, b.summary.nextDue?.day ?? LAST_DAY));

export const settledDebtsOf = (debts: readonly Debt[], direction: DebtDirection, today: string): DebtRow[] => rowsOf(debts, direction, today).filter((row) => row.summary.settled);

/** The movement a chat message is the card of; `null`: it was deleted. */
export const movementOfCard = (debt: Pick<Debt, 'movements'>, seq: number): DebtTimelineRow | null => debtTimeline(debt.movements).find((row) => row.seq === seq) ?? null;

export const reminderLine = (debt: Pick<Debt, 'plan' | 'remind'>): string => (debt.plan && debt.remind ? `Recordatorio: cada día ${debt.plan.dueDay}, ${REMINDER_HOUR}` : 'Recordatorio apagado');

export const reminderHint = (dueDay: number | null): string => (dueDay ? `El día ${dueDay}, a las ${REMINDER_HOUR}` : `A las ${REMINDER_HOUR}`);

/** A plan still being written: either number may be missing. */
export type PlanDraft = { monthlyCents: number | null; dueDay: number | null; /** Only once the person chose it. */ firstMonth?: string };

export const planOfDraft = (draft: PlanDraft): DebtPlan => ({ monthlyCents: draft.monthlyCents ?? 0, dueDay: draft.dueDay ?? 0, ...(draft.firstMonth ? { firstMonth: draft.firstMonth } : {}) });

/** «Primera cuota» as the engine counts it; empty while the day is not one. */
export const firstDueOf = (draft: PlanDraft, loanDay: string): string => (checkDebtPlan({ ...planOfDraft(draft), monthlyCents: 1 }).ok ? debtFirstDue(planOfDraft(draft), loanDay) : '');

/** «Terminas en jul 2027»; `null` while a number is missing. */
export function planLine(params: { direction: DebtDirection; loan: { cents: number | null; day: string }; plan: PlanDraft; today: string }): string | null {
  const plan = planOfDraft(params.plan);
  if (!params.loan.cents || !checkDebtPlan(plan).ok) return null;
  const { endsOn } = debtSummary({ movements: [{ id: '', kind: 'loan', cents: params.loan.cents, day: params.loan.day }], plan }, params.today);
  return endsOn ? `${params.direction === 'owe' ? 'Terminas' : 'Termina'} en ${debtMonthLabel(endsOn)}` : null;
}

const MIME_OF_KIND: Partial<Record<DebtProof['kind'], string>> = { image: 'image/jpeg', video: 'video/mp4' };
const isPdfName = (name: string) => /\.pdf$/i.test(name.trim());
export const isPdfProof = (proof: Pick<DebtProof, 'kind' | 'name' | 'url'>): boolean => proof.kind === 'file' && (isPdfName(proof.name) || isPdfName(proof.url));

/** A proof as the file viewer takes it. */
export function debtProofFile(proof: DebtProof, when: string): ViewableFile {
  const mime = isPdfProof(proof) ? 'application/pdf' : MIME_OF_KIND[proof.kind];
  return { url: proof.url, name: proof.name, when, ...(mime ? { mime } : {}), ...(proof.thumbUrl ? { thumbUrl: proof.thumbUrl } : {}) };
}

/** The debt's own chat, to open it before the list brings it. */
export const chatOfDebt = (debt: Debt, myUserId: string): NewChat => ({ id: debt.chatId, name: debtChatName(debt), kind: 'notas', memberIds: [myUserId], debtId: debt.id });

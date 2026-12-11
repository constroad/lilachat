import { checkDebtMovement, checkDebtPlan, debtDayLabel, debtMoney, debtSummary, MAX_DEBT_PROOFS, type Debt, type DebtCurrency, type DebtMovement, type DebtMovementKind } from '@lilachat/shared';
import type { FotoAEnviar } from '../envioDeFotos';
import { planOfDraft, type PlanDraft } from './debtLabels';

/** What the debt sheets type, check and save. PURE: the money rules are the engine's (`shared/src/debts.ts`). */
export type ProofFile = FotoAEnviar & { hd?: boolean };
export type MovementDraft = { kind: DebtMovementKind; cents: number; day: string; note: string };

const NOON = 12;
const BIG_FONT = 40;
const SMALLEST_FONT = 22;
/** Letters that fit at the big size beside «S/» in a 360 dp phone. */
const LETTERS_AT_BIG = 8;
const LETTER_SHRINK = 2.6;

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** «6,000.00»: the symbol goes outside the field. */
export const amountText = (cents: number): string => debtMoney(cents).replace(/^\S+\s/, '');
export const typedAmount = (text: string): string => text.replace(/[^\d.,]/g, '').replace(/^[.,]+/, '');
export const amountFontSize = (text: string): number => Math.round(Math.max(SMALLEST_FONT, BIG_FONT - Math.max(0, text.length - LETTERS_AT_BIG) * LETTER_SHRINK));

export type QuickAmount = { id: 'instalment' | 'all'; label: string; cents: number };

/** «Cuota S/ 600.00» and «Todo S/ 4,200.00»; only «Todo» when they are the same. */
export function quickAmounts(debt: Debt, today: string): QuickAmount[] {
  const { nextDue, leftCents } = debtSummary(debt, today);
  const all: QuickAmount = { id: 'all', label: `Todo ${debtMoney(leftCents, debt.currency)}`, cents: leftCents };
  if (!nextDue || nextDue.cents === leftCents) return [all];
  return [{ id: 'instalment', label: `Cuota ${debtMoney(nextDue.cents, debt.currency)}`, cents: nextDue.cents }, all];
}

export function startingCents(debt: Debt, today: string): number {
  const { nextDue, leftCents } = debtSummary(debt, today);
  return nextDue?.cents ?? leftCents;
}

const missingLine = (debt: Pick<Debt, 'direction' | 'currency'>, cents: number) => `${debt.direction === 'owe' ? 'te' : 'le'} faltan ${debtMoney(cents, debt.currency)}`;
/** What is left does not depend on the day. */
const leftOf = (movements: readonly DebtMovement[]) => debtSummary({ movements: [...movements] }, '').leftCents;

/** «Después de este pago te faltan S/ 3,600.00»; `null` while the amount cannot be saved. */
export function afterMovementLine(debt: Debt, next: { kind: DebtMovementKind; cents: number | null }): string | null {
  if (!next.cents) return null;
  const draft = { kind: next.kind, cents: next.cents, day: '2026-01-01' };
  if (!checkDebtMovement({ movements: debt.movements, currency: debt.currency, next: draft }).ok) return null;
  return `Después de este ${next.kind === 'loan' ? 'préstamo' : 'pago'} ${missingLine(debt, leftOf([...debt.movements, { id: '', ...draft }]))}`;
}

/** The phone's own calendar: a day has no hour, and noon keeps it from moving with the time zone. */
export function dateOfDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, date, NOON);
}
export const dayOfDate = (date: Date): string => `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
export const dayChoiceLabel = (day: string, today: string): string => (!day ? 'Elige la fecha' : day === today ? `Hoy, ${debtDayLabel(day, today)}` : debtDayLabel(day, today));

/** Of the debt a write answered, the movement this sheet wrote: its card's `seq` is where the proofs go. */
export const createdMovement = (debt: Pick<Debt, 'movements'>, known: ReadonlySet<string>, draft: MovementDraft): DebtMovement | undefined =>
  debt.movements.filter((one) => !known.has(one.id) && one.kind === draft.kind && one.cents === draft.cents && one.day === draft.day && (one.note ?? '') === draft.note.trim()).at(-1);

/** More files, without repeats and up to the limit; `taken`: the ones already picked from the chat. */
export function addProofFiles(current: readonly ProofFile[], added: readonly ProofFile[], taken: number): ProofFile[] {
  const seen = new Set(current.map((file) => file.uri));
  return [...current, ...added.filter((file) => !seen.has(file.uri) && Boolean(seen.add(file.uri)))].slice(0, Math.max(0, MAX_DEBT_PROOFS - taken));
}

const PROOF_KINDS: ReadonlySet<string> = new Set(['image', 'video', 'file']);
export const canBeProof = (message: { kind: string; media?: { url?: string } | null; deletedAt?: string | null }): boolean => PROOF_KINDS.has(message.kind) && Boolean(message.media?.url) && !message.deletedAt;

export function sheetTexts(debt: Debt, kind: DebtMovementKind, editing: boolean): { title: string; subtitle: string; save: string } {
  const owe = debt.direction === 'owe';
  // The money goes from me to them in a payment of mine or a loan of mine.
  const toThem = owe === (kind === 'payment');
  const subtitle = `${toThem ? 'A' : 'De'} ${debt.person} · ${missingLine(debt, leftOf(debt.movements))}`;
  if (editing) return { title: kind === 'loan' ? 'Corregir préstamo' : 'Corregir pago', subtitle, save: 'Guardar cambios' };
  if (kind === 'loan') return { title: owe ? 'Me prestó más' : 'Le presté más', subtitle, save: 'Guardar préstamo' };
  return { title: 'Registrar pago', subtitle, save: 'Guardar pago' };
}

export type NewDebtDraft = { person: string; currency: DebtCurrency; cents: number | null; day: string; note: string; plan: PlanDraft | null };
export type NewDebtErrors = { person?: string; amount?: string; day?: string; plan?: string };

/** Each problem on its own field, with the engine's words. */
export function checkNewDebt(draft: NewDebtDraft): NewDebtErrors {
  const amount = draft.cents === null ? { ok: false as const, message: 'Escribe cuánto.' } : checkDebtMovement({ movements: [], currency: draft.currency, next: { kind: 'loan', cents: draft.cents, day: '2026-01-01', note: draft.note } });
  const day = checkDebtMovement({ movements: [], currency: draft.currency, next: { kind: 'loan', cents: 1, day: draft.day } });
  const plan = draft.plan ? checkDebtPlan(planOfDraft(draft.plan)) : { ok: true as const };
  return {
    ...(draft.person.trim() ? {} : { person: 'Escribe con quién es la deuda.' }),
    ...(amount.ok ? {} : { amount: amount.message }),
    ...(day.ok ? {} : { day: day.message }),
    ...(plan.ok ? {} : { plan: plan.message }),
  };
}

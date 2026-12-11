import type { Debt, DebtMovement } from '@lilachat/shared';
import type { DebtRecord } from './debtModel.js';
import { proofsOf } from './debtProofs.js';

export const movementsOf = (debt: Pick<DebtRecord, 'movements'>): DebtMovement[] =>
  debt.movements.map((one) => ({ id: String(one._id), kind: one.kind, cents: one.cents, day: one.day, ...(one.note ? { note: one.note } : {}), ...(one.seq ? { seq: one.seq } : {}) }));

/** The debt without its files: the list of debts does not draw them. */
export const debtRowOf = (debt: DebtRecord): Debt => ({
  id: String(debt._id),
  chatId: String(debt.chatId),
  person: debt.person,
  direction: debt.direction,
  currency: debt.currency,
  ...(debt.plan ? { plan: { monthlyCents: debt.plan.monthlyCents, dueDay: debt.plan.dueDay, ...(debt.plan.firstMonth ? { firstMonth: debt.plan.firstMonth } : {}) } } : {}),
  remind: debt.remind,
  movements: movementsOf(debt),
});

export async function debtViewOf(debt: DebtRecord): Promise<Debt> {
  const proofs = await proofsOf(debt);
  const row = debtRowOf(debt);
  return { ...row, movements: row.movements.map((one) => (proofs.has(one.id) ? { ...one, proofs: proofs.get(one.id) } : one)) };
}

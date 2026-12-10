import { debtReminderTitle, debtRingAt, debtSummary, limaDayKey } from '@lilachat/shared';
import { DebtModel, type DebtRecord } from './debtModel.js';
import { ReminderModel } from './eventModels.js';
import { movementsOf } from './debtView.js';

/**
 * The debt's reminder follows the debt: paying moves it to the next instalment,
 * a half payment leaves the other half in its title, and paying it all turns it
 * off. It is a monthly reminder of its notes chat, so it rings and shows like
 * any other (`reminderCron.ts`).
 */
export async function syncDebtReminder(debt: DebtRecord, now: Date = new Date()): Promise<void> {
  const today = limaDayKey(now);
  const numbers = { movements: movementsOf(debt), plan: debt.plan, remind: debt.remind };
  const startsAt = debtRingAt(numbers, now, today);
  const due = debtSummary(numbers, today).nextDue;
  if (!startsAt || !due || !debt.plan) {
    if (debt.reminderId) await ReminderModel.updateOne({ _id: debt.reminderId }, { $set: { active: false } });
    return;
  }
  const set = {
    title: debtReminderTitle(debt, due.cents),
    startsAt,
    recurrence: 'monthly' as const,
    repeat: { every: 1, monthDay: 'same' as const, day: debt.plan.dueDay },
    active: true,
    remindedAt: null,
    advanceSent: [],
  };
  const updated = debt.reminderId ? await ReminderModel.updateOne({ _id: debt.reminderId }, { $set: set }) : null;
  if (updated?.matchedCount) return;
  const reminder = await ReminderModel.create({ userId: debt.ownerId, chatId: debt.chatId, ...set });
  await DebtModel.updateOne({ _id: debt._id }, { $set: { reminderId: reminder._id } });
}

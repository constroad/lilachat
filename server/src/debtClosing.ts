import type { Types } from 'mongoose';
import { ChatModel } from './chatModels.js';
import { DebtModel } from './debtModel.js';
import { ReminderModel } from './eventModels.js';

/**
 * «Eliminar chat» on a debt's chat deletes the debt: out of «Deudas» and its
 * reminder stops. The record stays with its date, so a mistake can be repaired
 * by hand; the chat becomes a plain notes chat.
 */
export async function deleteDebtOfChat(chatId: Types.ObjectId, ownerId: Types.ObjectId): Promise<void> {
  const debt = await DebtModel.findOneAndUpdate({ chatId, ownerId, deletedAt: null }, { $set: { deletedAt: new Date() } }).select('reminderId').lean();
  if (!debt) return;
  await Promise.all([
    ...(debt.reminderId ? [ReminderModel.updateOne({ _id: debt.reminderId }, { $set: { active: false } })] : []),
    ChatModel.updateOne({ _id: chatId }, { $unset: { debtId: 1 } }),
  ]);
}

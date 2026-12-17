import { avisarCambioDeTarjeta } from './avisoDeTarjeta.js';
import { ReminderModel } from './eventModels.js';

/**
 * «Eliminar después de sonar» (José 17/12: «crear de una sola vez: ocurre y eliminarse»). It rings, stays off
 * for an hour —«Posponer» and the alarm still open read it— and then goes away as if deleted by hand.
 * Turning it on again or moving its hour clears `remindedAt`, so it is no longer among these.
 */
const HOUR_MS = 3_600_000;
const MAX_PER_PASS = 50;

export async function deleteRungReminders(now: Date): Promise<number> {
  const rung = { deleteAfter: true, recurrence: 'once', active: false, remindedAt: { $ne: null, $lte: new Date(now.getTime() - HOUR_MS) } } as const;
  const found = await ReminderModel.find(rung).sort({ remindedAt: 1 }).limit(MAX_PER_PASS).select('chatId').lean();
  // Each asked again with the same conditions: someone may have just turned it on.
  const deleted = await Promise.all(
    found.map(async (reminder) => {
      const { deletedCount } = await ReminderModel.deleteOne({ ...rung, _id: reminder._id });
      if (deletedCount > 0) void avisarCambioDeTarjeta({ chatId: reminder.chatId, tipo: 'recordatorio', id: reminder._id });
      return deletedCount > 0;
    })
  );
  return deleted.filter(Boolean).length;
}

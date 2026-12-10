import type { Debt } from '@lilachat/shared';
import { addMovement, editMovement, type DebtReply, type MovementValues, type NewMovement } from './debtsApi';
import { createdMovement } from './debtForm';
import { keepDebt } from './debtStore';

/**
 * Writes it and finds its card. When an earlier try did arrive but its answer
 * was lost, the server keeps THAT one; if the person changed something since,
 * it is corrected to what the sheet says now.
 */
export async function writeMovement(jwt: string, opened: Debt, movement: NewMovement): Promise<DebtReply & { cardSeq?: number }> {
  const reply = await addMovement(jwt, opened.id, movement);
  if (!reply.ok) return reply;
  keepDebt(reply.data.debt);
  const known = new Set(opened.movements.map((one) => one.id));
  const written = createdMovement(reply.data.debt, known, movement);
  if (written) return { ...reply, cardSeq: written.seq };
  const earlier = reply.data.debt.movements.filter((one) => !known.has(one.id) && one.kind === movement.kind).at(-1);
  if (!earlier) return reply;
  const values: MovementValues = { cents: movement.cents, day: movement.day, note: movement.note };
  const corrected = await editMovement(jwt, opened.id, earlier.id, values);
  if (corrected.ok) keepDebt(corrected.data.debt);
  return { ...corrected, cardSeq: earlier.seq };
}

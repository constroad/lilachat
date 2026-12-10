import type { Types } from 'mongoose';
import type { DebtProof } from '@lilachat/shared';
import { MessageModel, type Message } from './chatModels.js';
import { DebtModel, type DebtRecord } from './debtModel.js';
import { avisarCambioDeTarjeta } from './avisoDeTarjeta.js';
import { toAbsoluteMediaUrl } from './mediaClient.js';

const PROOF_KINDS: readonly Message['kind'][] = ['image', 'video', 'file'];

type ProofMessage = Pick<Message, 'seq' | 'kind' | 'media' | 'replyToSeq'>;

const asProof = (message: ProofMessage): DebtProof => ({
  seq: message.seq,
  kind: message.kind as DebtProof['kind'],
  name: message.media?.fileName ?? 'archivo',
  url: toAbsoluteMediaUrl(message.media!.url!),
  ...(message.media?.thumbUrl ? { thumbUrl: toAbsoluteMediaUrl(message.media.thumbUrl) } : {}),
});

/**
 * The proofs of every movement, by movement id: the files that answer its card
 * (a photo sent from «Registrar pago» goes by the phone's own file queue, so it
 * also works without signal) and the ones picked from the chat. One query.
 */
export async function proofsOf(debt: Pick<DebtRecord, 'chatId' | 'movements'>): Promise<Map<string, DebtProof[]>> {
  const cards = debt.movements.flatMap((one) => (one.seq ? [one.seq] : []));
  const picked = debt.movements.flatMap((one) => one.proofSeqs ?? []);
  const found = new Map<string, DebtProof[]>();
  if (cards.length + picked.length === 0) return found;
  const messages = await MessageModel.find({
    chatId: debt.chatId,
    kind: { $in: PROOF_KINDS },
    'media.url': { $exists: true },
    deletedAt: { $exists: false },
    $or: [{ replyToSeq: { $in: cards } }, { seq: { $in: picked } }],
  })
    .select('seq kind media replyToSeq')
    .sort({ seq: 1 })
    .lean<ProofMessage[]>();
  for (const movement of debt.movements) {
    const own = messages.filter((message) => (movement.seq !== undefined && message.replyToSeq === movement.seq) || movement.proofSeqs?.includes(message.seq));
    if (own.length) found.set(String(movement._id), own.map(asProof));
  }
  return found;
}

/** Of these messages, the ones of that chat that are files. */
export async function filesAmong(chatId: Types.ObjectId, seqs: readonly number[]): Promise<number[]> {
  if (seqs.length === 0) return [];
  const messages = await MessageModel.find({ chatId, seq: { $in: seqs }, kind: { $in: PROOF_KINDS }, deletedAt: { $exists: false } }).select('seq').lean();
  return messages.map((message) => message.seq);
}

/** A file that answers a movement's card: the debt is read again on my devices. It never throws: the message already went out. */
export async function announceDebtProof(message: { chatId: Types.ObjectId; kind?: string; replyToSeq?: number }): Promise<void> {
  if (!message.replyToSeq || !(PROOF_KINDS as readonly string[]).includes(message.kind ?? '')) return;
  try {
    const debt = await DebtModel.findOne({ chatId: message.chatId, 'movements.seq': message.replyToSeq }).select('_id').lean();
    if (debt) await avisarCambioDeTarjeta({ chatId: message.chatId, tipo: 'deuda', id: debt._id });
  } catch (error) {
    console.error('[debts] could not announce the proof:', error instanceof Error ? error.message : error);
  }
}

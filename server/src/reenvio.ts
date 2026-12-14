import { Types } from 'mongoose';
import { forwardedCopyOf } from '@lilachat/shared';
import { ChatModel, MessageModel, type Message } from './chatModels.js';
import { ForbiddenChatError, sendMessage } from './chatService.js';

type ResultadoDeReenvio =
  | { ok: true; message: Message; members?: string[]; duplicate: boolean }
  | { ok: false; status: 400 | 403 | 404; motivo: string };

const NO_EXISTE = { ok: false as const, status: 404 as const, motivo: 'Ese mensaje ya no existe.' };

/**
 * Reenviar un mensaje (auditoría 19/10; tarjetas, ubicaciones y contactos
 * 13/12): se copia la REFERENCIA —el mismo `mediaId`, la misma tarjeta—
 * según `forwardedCopyOf`, como mensaje de quien reenvía. Solo desde un chat del que soy miembro, nada
 * borrado ni cifrado; el destino lo valida `sendMessage` (miembro y no
 * secreto). Idempotente por `clientKey`.
 */
export async function reenviarMensaje(params: { quien: Types.ObjectId; desde: string; seq: number; hacia: string; clientKey: string }): Promise<ResultadoDeReenvio> {
  if (!Types.ObjectId.isValid(params.desde) || !Number.isInteger(params.seq) || !params.clientKey) {
    return { ok: false, status: 400, motivo: 'Faltan datos para reenviar.' };
  }
  const desde = new Types.ObjectId(params.desde);
  if (!(await ChatModel.exists({ _id: desde, 'members.userId': params.quien, encrypted: { $ne: true } }))) return NO_EXISTE;
  const original = await MessageModel.findOne({ chatId: desde, seq: params.seq, deletedAt: null }).select('kind body media envelope card files ref location contact wink').lean<Message | null>();
  // José 13/12: the whole content (card, album, location, contact, sticker), not only the text.
  const copy = original ? forwardedCopyOf(original) : null;
  if (!copy) return NO_EXISTE;
  try {
    const result = await sendMessage({ chatId: params.hacia, senderId: params.quien, clientKey: params.clientKey, ...copy, forwarded: true });
    return { ok: true, ...result, duplicate: Boolean(result.duplicate) };
  } catch (error) {
    if (error instanceof ForbiddenChatError) return { ok: false, status: 403, motivo: 'No puedes escribir en ese chat.' };
    throw error;
  }
}

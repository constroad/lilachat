import type { Types } from 'mongoose';
import type { BotPin } from '@lilachat/shared';
import { ChatModel, type Chat } from '../chatModels.js';
import { pinFor, unpin } from '../mensajesFijados.js';
import { tellPinsMoved } from '../pinNotices.js';

/**
 * An app pins ITS messages (José 17/12, `specs/BOTS-API.spec.md` §b): it needs no admin, only to be in the
 * group or channel. No «X fijó un mensaje» line: an app does it every day and it would be noise.
 */
type PinChat = Pick<Chat, '_id' | 'kind' | 'encrypted' | 'fijados' | 'members'>;
type Asked = { chatId: Types.ObjectId; botUserId: Types.ObjectId };

const pinChat = (chatId: Types.ObjectId) => ChatModel.findById(chatId).select('kind encrypted fijados members.userId').lean<PinChat | null>();

/** Why an app cannot pin there, or `null`. Asked before publishing or editing, so a refusal leaves nothing done. */
export async function pinRefusal({ chatId, botUserId }: Asked): Promise<{ status: 400 | 403; error: string; message: string } | null> {
  const chat = await pinChat(chatId);
  if (chat?.kind !== 'group' || chat.encrypted) return { status: 400, error: 'invalid_request', message: 'pin solo vale en un canal o grupo, no en un 1:1 ni en un chat secreto.' };
  const inside = chat.members.some((member) => String(member.userId) === String(botUserId));
  return inside ? null : { status: 403, error: 'not_in_channel', message: 'El bot no está en ese canal o grupo.' };
}

/** Pins it (or renews its hours), or takes it off with `null`. */
export async function applyBotPin({ chatId, botUserId, seq, pin }: Asked & { seq: number; pin: BotPin | null }): Promise<void> {
  const chat = await pinChat(chatId);
  if (!chat) return;
  if (pin) await pinFor({ chat, by: botUserId, seq, hours: pin.hours });
  else if (!(await unpin(chatId, seq))) return;
  tellPinsMoved(chat);
}

import { Types } from 'mongoose';
import { BOT_MARKS_EVENT, BOT_MARK_LIMITS, botMarkKeyOf, botMarkSlot, sameBotMark, validateBotMark, type BotMark, type BotMarks } from '@lilachat/shared';
import { ChatModel, MessageModel, type Chat, type Message } from '../chatModels.js';
import { emitToMembers } from '../reparto.js';
import type { BotInstallation } from './botModels.js';

/**
 * A bot's status mark on ANY message of a chat it is in (José 25/12, `specs/as-is/bots-api-y-tarjetas.md`): in
 * #flujo-caja Lila says under each voucher whether Portal has it. Each bot writes only its own slots,
 * `botMarks.<botUserId>:<key>`, one field at a time, so two bots never step on each other. A retry with the same
 * mark writes nothing and tells nobody; a change goes to every member as `msg.botMarks` with the whole map.
 */
type Marker = Pick<BotInstallation, 'workspaceId' | 'botUserId'>;
type MarkError = { status: number; error: string; message: string };
type MarkedMessage = Pick<Message, '_id' | 'seq' | 'kind' | 'deletedAt' | 'botMarks'>;
type Target = { chat: Pick<Chat, '_id' | 'members'>; message: MarkedMessage };
export type MarkWire = { message: { id: string; seq: number; channel_id: string }; mark: Omit<BotMark, 'botId'>; changed: boolean };

const fail = (status: number, error: string, message: string): MarkError => ({ status, error, message });
const NO_CHAT = fail(404, 'channel_not_found', 'Ese chat no existe en el espacio.');
const NO_MESSAGE = fail(404, 'message_not_found', 'Ese mensaje no existe o se borró.');

/** The chat and message a bot may mark: a chat of its space where it is a member, a live message that is not a notice. */
async function targetOf(bot: Marker, chatId: string, rawSeq: string): Promise<Target | MarkError> {
  if (!Types.ObjectId.isValid(chatId)) return NO_CHAT;
  const seq = Number(rawSeq);
  if (!Number.isInteger(seq) || seq < 1) return fail(400, 'invalid_request', 'seq: un número entero desde 1.');
  const chat = await ChatModel.findOne({ _id: chatId, workspaceId: bot.workspaceId }).select('_id members.userId').lean<Target['chat'] | null>();
  if (!chat) return NO_CHAT;
  if (!chat.members.some((member) => String(member.userId) === String(bot.botUserId))) return fail(403, 'not_in_channel', 'El bot no está en ese chat.');
  const message = await MessageModel.findOne({ chatId: chat._id, seq }).select('_id seq kind deletedAt botMarks').lean<MarkedMessage | null>();
  if (!message || message.deletedAt || message.kind === 'system') return NO_MESSAGE;
  return { chat, message };
}

async function tellMarks(target: Target): Promise<void> {
  const now = await MessageModel.findById(target.message._id).select('botMarks').lean<Pick<Message, 'botMarks'> | null>();
  const marks: BotMarks | null = now?.botMarks && Object.keys(now.botMarks).length ? now.botMarks : null;
  emitToMembers(target.chat.members.map((member) => String(member.userId)), BOT_MARKS_EVENT, { chatId: String(target.chat._id), seq: target.message.seq, botMarks: marks });
}

const wireOf = (target: Target, mark: BotMark, changed: boolean): MarkWire => ({
  message: { id: String(target.message._id), seq: target.message.seq, channel_id: String(target.chat._id) },
  mark: { key: mark.key, status: mark.status, label: mark.label, ...(mark.url ? { url: mark.url } : {}), at: mark.at },
  changed,
});

/** `PUT /api/bots/messages/:chatId/:seq/mark`. */
export async function setBotMark(bot: Marker, chatId: string, seq: string, body: unknown): Promise<MarkWire | MarkError> {
  const valid = validateBotMark(body);
  if (!valid.ok) return fail(400, 'invalid_request', valid.message);
  const target = await targetOf(bot, chatId, seq);
  if ('error' in target) return target;
  const slot = botMarkSlot(String(bot.botUserId), valid.mark.key);
  const existing = target.message.botMarks ?? {};
  const previous = existing[slot];
  if (previous && sameBotMark(valid.mark, previous)) return wireOf(target, previous, false);
  if (!previous && Object.keys(existing).length >= BOT_MARK_LIMITS.perMessage) return fail(409, 'too_many_marks', `Un mensaje lleva hasta ${BOT_MARK_LIMITS.perMessage} marcas.`);
  const mark: BotMark = { botId: String(bot.botUserId), ...valid.mark, at: new Date().toISOString() };
  await MessageModel.updateOne({ _id: target.message._id }, { $set: { [`botMarks.${slot}`]: mark } });
  await tellMarks(target);
  return wireOf(target, mark, true);
}

/** `DELETE /api/bots/messages/:chatId/:seq/mark?key=`: true when there was one to clear, also when there was not. */
export async function clearBotMark(bot: Marker, chatId: string, seq: string, rawKey: unknown): Promise<true | MarkError> {
  const key = botMarkKeyOf(rawKey);
  if (!key.ok) return fail(400, 'invalid_request', key.message);
  const target = await targetOf(bot, chatId, seq);
  if ('error' in target) return target;
  const path = `botMarks.${botMarkSlot(String(bot.botUserId), key.key)}`;
  const cleared = await MessageModel.updateOne({ _id: target.message._id, [path]: { $exists: true } }, { $unset: { [path]: 1 } });
  if (cleared.modifiedCount !== 1) return true;
  // The last one gone takes the empty map with it: the message reads as it was.
  await MessageModel.updateOne({ _id: target.message._id, botMarks: {} }, { $unset: { botMarks: 1 } });
  await tellMarks(target);
  return true;
}

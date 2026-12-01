import { Types } from 'mongoose';
import { noteTeamReply } from './botProspects.js';
import { isPdfMedia, toInternationalPhone } from '@lilachat/shared';
import { ChatModel, MessageModel, type Chat, type Message } from '../chatModels.js';
import { UserModel } from '../models.js';
import { sendBotEvent } from './botEvents.js';
import { signedMessageFileUrl, signedMessageThumbnailUrl } from './botFiles.js';
import type { BotInstallation } from './botModels.js';
import { botOfUser, botsAmong, type BotOfUser } from './botRegistry.js';

/**
 * What people do that a bot hears (`specs/BOTS-API.spec.md` §c): a message in
 * its 1:1, one that names it in a channel or group, or any message there with
 * `channels:history` (pending 87); later edits and deletions of what it heard;
 * the files sent to it (pending 90); a tap on an action of its
 * card, a task of its checklist. Every person goes with their phone: agentes
 * maps it to the Portal user. Never awaited by who acted: a slow or failing
 * webhook does not hold a message.
 */
export type Person = { id: string; name: string | null; phone: string | null; /** Only with the `users:read.email` scope accepted: the verified email, or null. */ email?: string | null };

export async function personOf(userId: Types.ObjectId | string, scopes?: readonly string[]): Promise<Person> {
  const withEmail = scopes?.includes('users:read.email') === true;
  const user = await UserModel.findById(userId).select(withEmail ? 'name phone email emailVerifiedAt' : 'name phone').lean();
  const base = { id: String(userId), name: user?.name ?? null, phone: user ? toInternationalPhone(user.phone) || null : null };
  // An unverified email does not count (pending 95): the app links accounts by it.
  return withEmail ? { ...base, email: user?.email && user.emailVerifiedAt ? user.email : null } : base;
}

export const channelOf = (chat: Pick<Chat, '_id' | 'kind' | 'name' | 'channel' | 'prospectId' | 'whatsappId'>) => ({
  id: String(chat._id),
  kind: chat.channel ? 'channel' : chat.kind,
  ...(chat.name ? { name: chat.name } : {}),
  ...(chat.prospectId ? { prospect_id: chat.prospectId } : {}),
  ...(chat.whatsappId ? { whatsapp_id: chat.whatsappId } : {}),
});

/** Picked from the suggestions (`menciones`) or typed as text: «@Lila» names the bot either way. */
function mentionsBot(message: Pick<Message, 'body' | 'menciones'>, bot: Pick<BotOfUser, 'botUserId'>, botName: string): boolean {
  if (message.menciones?.some((mention) => mention.userId === String(bot.botUserId))) return true;
  const escaped = botName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Boolean(message.body && new RegExp(`(^|\\s)@${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(message.body));
}

const HISTORY_SCOPE = 'channels:history';
/** One page of a channel's files: a voucher channel sends few a day, more means narrowing the dates. */
const CHANNEL_FILES_PAGE = 100;
/** The kinds whose file goes to the app: a photo, a document, a voice note. Stickers and videos do not (nobody reads them, and a video is heavy). */
const FILE_KINDS: ReadonlySet<Message['kind']> = new Set(['image', 'file', 'audio']);

/** Its 1:1 always; a channel or group by mention, or entirely with `channels:history` (like Slack). */
export function botHears(params: { chatKind: Chat['kind']; named: boolean; scopes: readonly string[] }): boolean {
  return params.chatKind === 'direct' || params.named || params.scopes.includes(HISTORY_SCOPE);
}

export type HeardFile = { url: string; mime: string; name: string; size?: number; /** A PDF's page 1 as a JPEG, signed the same way (José 01/12: Portal takes only images as a voucher's photo). */ thumbnail_url?: string };

/** The message's file as the app reads it: a signed address of 15 minutes (pending 90), plus its page 1 for a PDF. */
export function filesOf(message: Pick<Message, '_id' | 'kind' | 'media'>, now = Date.now()): HeardFile[] {
  const media = message.media;
  if (!media?.url || !FILE_KINDS.has(message.kind)) return [];
  const pdfPage = message.kind === 'file' && isPdfMedia(media) ? { thumbnail_url: signedMessageThumbnailUrl(message._id, now) } : {};
  return [{ url: signedMessageFileUrl(message._id, now), mime: media.mime ?? 'application/octet-stream', name: media.fileName ?? media.mediaId, ...(media.sizeBytes ? { size: media.sizeBytes } : {}), ...pdfPage }];
}

/**
 * A message's files read again (agentes, 04/11): the addresses of `message.created`
 * die in 15 minutes and an approval can come later. Same rule as hearing it live,
 * so null (a 404) for a message this app never heard.
 */
export async function filesHeardBy(installation: Listener, messageId: string): Promise<ReturnType<typeof filesOf> | null> {
  if (!Types.ObjectId.isValid(messageId)) return null;
  const message = await MessageModel.findOne({ _id: messageId, deletedAt: { $exists: false } }).select('_id chatId senderId kind body menciones media envelope at').lean<Message | null>();
  if (!message) return null;
  const room = await roomOf(installation, message.chatId);
  return room && heardInRoom(message, installation, room) ? filesOf(message) : null;
}

type Listener = Pick<BotInstallation, 'workspaceId' | 'botUserId' | 'grantedScopes'>;
type Room = { chat: Chat; botName: string; joinedAt?: Date };

/** The app's place in a chat of its space: null when it is not there. */
async function roomOf(installation: Listener, chatId: Types.ObjectId | string): Promise<Room | null> {
  const [chat, botUser] = await Promise.all([
    ChatModel.findOne({ _id: chatId, workspaceId: installation.workspaceId }).select('kind members').lean<Chat | null>(),
    UserModel.findById(installation.botUserId).select('name').lean(),
  ]);
  const membership = chat?.members.find((member) => String(member.userId) === String(installation.botUserId));
  return chat && membership ? { chat, botName: botUser?.name ?? '', joinedAt: membership.joinedAt } : null;
}

/** The same rule as hearing it live: not its own, not encrypted, not from before it joined, and `botHears`. */
function heardInRoom(message: Message, installation: Listener, room: Room): boolean {
  if (message.envelope || String(message.senderId) === String(installation.botUserId)) return false;
  if (room.joinedAt && message.at < room.joinedAt) return false;
  return botHears({ chatKind: room.chat.kind, named: mentionsBot(message, installation, room.botName), scopes: installation.grantedScopes ?? [] });
}

/**
 * What the app heard in a channel between two dates (José, 05/11): the vouchers
 * sent before the preview existed, or while the app could not read them. Newest
 * first, one page; null (a 404) for a chat the app is not in.
 */
export async function channelFilesHeardBy(installation: Listener, chatId: string, range: { from: Date; to: Date }) {
  const room = Types.ObjectId.isValid(chatId) ? await roomOf(installation, chatId) : null;
  if (!room) return null;
  const found = await MessageModel.find({ chatId, kind: { $in: [...FILE_KINDS] }, at: { $gte: range.from, $lt: range.to }, deletedAt: { $exists: false } })
    .sort({ at: -1 })
    .limit(CHANNEL_FILES_PAGE + 1)
    .select('_id seq senderId kind body menciones media envelope at hiloDe')
    .lean<Message[]>();
  const heard = found.slice(0, CHANNEL_FILES_PAGE).filter((message) => message.media?.url && heardInRoom(message, installation, room));
  const authors = new Map(await Promise.all([...new Set(heard.map((message) => String(message.senderId)))].map(async (id) => [id, await personOf(id)] as const)));
  return { messages: heard.map((message) => ({ ...messageData(message), at: message.at, author: authors.get(String(message.senderId)), files: filesOf(message) })), has_more: found.length > CHANNEL_FILES_PAGE };
}

type Hearing = { chat: Chat; bots: { bot: BotOfUser; name: string }[] };

/** The chat and its bots (not the author) with their names, in two reads: null when no bot is there. */
async function hearingOf(message: Pick<Message, 'chatId' | 'senderId' | 'envelope'>, memberIds: readonly string[]): Promise<Hearing | null> {
  if (message.envelope) return null;
  const bots = (await botsAmong(memberIds)).filter((bot) => String(bot.botUserId) !== String(message.senderId));
  if (bots.length === 0) return null;
  const [chat, users] = await Promise.all([
    ChatModel.findById(message.chatId).select('_id kind name channel prospectId whatsappId').lean<Chat | null>(),
    UserModel.find({ _id: { $in: bots.map((bot) => bot.botUserId) } }).select('name').lean(),
  ]);
  if (!chat) return null;
  const names = new Map(users.map((user) => [String(user._id), user.name ?? '']));
  return { chat, bots: bots.map((bot) => ({ bot, name: names.get(String(bot.botUserId)) ?? '' })) };
}

const heardBy = (hearing: Hearing, bot: BotOfUser, named: boolean) => botHears({ chatKind: hearing.chat.kind, named, scopes: bot.scopes });
const messageData = (message: Message) => ({ id: String(message._id), seq: message.seq, text: message.body ?? '', ...(message.hiloDe ? { thread_of: message.hiloDe } : {}) });
const installationOf = (bot: BotOfUser) => ({ _id: bot.installationId, workspaceId: bot.workspaceId });

/** Who `message` replies to (agentes 20/11, «Responder»): its `idempotency_key` comes back only when a bot posted the original. */
async function replyToOf(message: Pick<Message, 'chatId' | 'replyToSeq'>): Promise<{ id: string; seq: number; idempotency_key?: string } | undefined> {
  if (!message.replyToSeq) return undefined;
  const original = await MessageModel.findOne({ chatId: message.chatId, seq: message.replyToSeq }).select('_id seq botIdempotencyKey').lean<Pick<Message, '_id' | 'seq' | 'botIdempotencyKey'> | null>();
  if (!original) return undefined;
  return { id: String(original._id), seq: original.seq, ...(original.botIdempotencyKey ? { idempotency_key: original.botIdempotencyKey } : {}) };
}

/** A message just sent: the bots among the members that hear it (`botHears`), with its file if it has one. */
export async function botsHearMessage(message: Message, memberIds: readonly string[]): Promise<boolean> {
  const files = filesOf(message);
  if (!message.body && files.length === 0) return false;
  const hearing = await hearingOf(message, memberIds);
  if (!hearing) return false;
  if (hearing.chat.prospectId) await noteTeamReply(message).catch((error: unknown) => console.error('[prospectos] no se pudo anotar la respuesta:', error instanceof Error ? error.message : error));
  const replyTo = await replyToOf(message);
  let heard = false;
  for (const { bot, name } of hearing.bots) {
    const named = mentionsBot(message, bot, name);
    if (!heardBy(hearing, bot, named)) continue;
    heard = true;
    const data = { channel: channelOf(hearing.chat), message: { ...messageData(message), mentions_bot: named, ...(files.length ? { files } : {}), ...(replyTo ? { reply_to: replyTo } : {}) }, author: await personOf(message.senderId) };
    await sendBotEvent(installationOf(bot), 'message.created', data);
  }
  return heard;
}

/**
 * A message edited (pending 87b: «mejor a las 05:00»): to the bots that hear
 * the new text, with the text before only for those that heard it too.
 */
export async function botsHearEdit(message: Message, previous: Message, memberIds: readonly string[]): Promise<void> {
  const hearing = await hearingOf(message, memberIds);
  if (!hearing) return;
  for (const { bot, name } of hearing.bots) {
    const named = mentionsBot(message, bot, name);
    const heardBefore = heardBy(hearing, bot, mentionsBot(previous, bot, name));
    if (!heardBy(hearing, bot, named) && !heardBefore) continue;
    const data = { channel: channelOf(hearing.chat), message: { ...messageData(message), mentions_bot: named, ...(heardBefore ? { previous_text: previous.body ?? '' } : {}) }, author: await personOf(message.senderId) };
    await sendBotEvent(installationOf(bot), 'message.edited', data);
  }
}

/** A message deleted for everyone: to the bots that heard it, without its content (it is gone). */
export async function botsHearDelete(previous: Message, memberIds: readonly string[], deletedBy: Types.ObjectId): Promise<void> {
  const hearing = await hearingOf(previous, memberIds);
  if (!hearing) return;
  for (const { bot, name } of hearing.bots) {
    if (!heardBy(hearing, bot, mentionsBot(previous, bot, name))) continue;
    const data = { channel: channelOf(hearing.chat), message: { id: String(previous._id), seq: previous.seq, ...(previous.hiloDe ? { thread_of: previous.hiloDe } : {}) }, by: await personOf(deletedBy) };
    await sendBotEvent(installationOf(bot), 'message.deleted', data);
  }
}

/** Someone tapped an action of a bot's card. */
export async function botHearsAction(params: { message: Pick<Message, '_id' | 'chatId' | 'seq' | 'senderId'>; action: { id: string; value: string }; userId: Types.ObjectId }): Promise<boolean> {
  const bot = await botOfUser(String(params.message.senderId));
  if (!bot) return false;
  const data = { message: { id: String(params.message._id), seq: params.message.seq }, channel: { id: String(params.message.chatId) }, action: params.action, user: await personOf(params.userId) };
  await sendBotEvent({ _id: bot.installationId, workspaceId: bot.workspaceId }, 'button.click', data);
  return true;
}

/** A task the bot added, or of a checklist it created, was marked or unmarked. */
export async function botHearsChecklist(params: { checklist: { _id: Types.ObjectId; title: string; createdBy: Types.ObjectId; chatId: Types.ObjectId; cardSeq?: number }; item: { id: string; text: string; done: boolean; assignee?: Types.ObjectId | null; addedBy?: Types.ObjectId; sourceKey?: string; taskKey?: string }; userId: Types.ObjectId }): Promise<void> {
  const bot = (params.item.addedBy ? await botOfUser(String(params.item.addedBy)) : null) ?? (await botOfUser(String(params.checklist.createdBy)));
  if (!bot) return;
  const assignee = params.item.assignee ? await personOf(params.item.assignee) : null;
  const card = params.checklist.cardSeq ? await MessageModel.findOne({ chatId: params.checklist.chatId, seq: params.checklist.cardSeq }).select('_id').lean() : null;
  const data = {
    checklist: { id: String(params.checklist._id), title: params.checklist.title, message_id: card ? String(card._id) : null },
    item: { id: params.item.id, text: params.item.text, done: params.item.done, ...(params.item.taskKey ? { key: params.item.taskKey } : {}), ...(params.item.sourceKey ? { source_key: params.item.sourceKey } : {}), ...(assignee?.phone ? { assignee_phone: assignee.phone } : {}) },
    user: await personOf(params.userId),
  };
  await sendBotEvent({ _id: bot.installationId, workspaceId: bot.workspaceId }, 'checklist.item.toggled', data);
}

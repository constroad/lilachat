import { Types } from 'mongoose';
import { isWhatsappOwnLine, normalizePeruPhone, toInternationalPhone, whatsappGroupPeople, whatsappGroupWithMentionNames, whatsappMentionedPhones, whatsappPhoneNames, type WhatsappChoice, type WhatsappGroupMessage, type WhatsappGroupPerson, type WhatsappGroupView } from '@lilachat/shared';
import { ChatModel, MessageModel, type Message } from '../chatModels.js';
import { toClientMessage } from '../messageView.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { UserModel } from '../models.js';

/**
 * What the client's WhatsApp group writes, in its channel's «WhatsApp» tab (José 24/12: only for
 * admins). Obrix does not read the company's number itself: agentes mirrors every group of the lines it holds into a
 * Dali space (`PUT /api/bots/whatsapp/:waId`, `Chat.whatsappId`). The tab reads that mirror only from a space of the
 * SAME owner: a copy kept by anyone else is never shown. The caller checks that the reader is an admin.
 */
const GROUP_LIMIT = 60;
const SHOWN_KINDS: Message['kind'][] = ['text', 'image', 'video', 'file', 'audio', 'location'];

type MirrorMessage = Pick<Message, '_id' | 'chatId' | 'kind' | 'body' | 'media' | 'at' | 'prospect' | 'senderId'>;

/** The spaces of the same owner as this one, itself included. */
export async function sameOwnerSpaces(workspaceId: Types.ObjectId): Promise<Types.ObjectId[]> {
  const space = await WorkspaceModel.findById(workspaceId).select('ownerId').lean<{ ownerId: Types.ObjectId } | null>();
  if (!space) return [];
  return (await WorkspaceModel.find({ ownerId: space.ownerId }).select('_id').lean<{ _id: Types.ObjectId }[]>()).map((one) => one._id);
}

/**
 * Who wrote what carries no `prospect`: agentes always names the group's people (`as_contact`), so these are the
 * mirror space's own members writing from Obrix (OBRA AUCALLAMA, 24/12: 22 of 60 were José's photos). Their Obrix name,
 * never a bot's: the reader is an admin of a space of the same owner.
 */
async function peopleNamesOf(messages: readonly MirrorMessage[]): Promise<Map<string, string>> {
  const ids = [...new Set(messages.filter((one) => !one.prospect?.name).map((one) => String(one.senderId)))];
  if (!ids.length) return new Map();
  const people = await UserModel.find({ _id: { $in: ids }, app: { $exists: false } }).select('name').lean<{ _id: Types.ObjectId; name?: string }[]>();
  return new Map(people.filter((one) => one.name).map((one) => [String(one._id), one.name!]));
}

type MirrorGroup = { name: string; key: string };

/** `own`: the company's line itself wrote it (agentes' name for it, no phone), so the tab can merge Obrix's echoes. */
function toGroupMessage(one: MirrorMessage, group: MirrorGroup, names: ReadonlyMap<string, string>): WhatsappGroupMessage {
  const media = one.media ? toClientMessage(one as Message).media : undefined;
  return {
    id: String(one._id),
    group: group.name,
    groupKey: group.key,
    at: new Date(one.at).toISOString(),
    author: one.prospect?.name ?? names.get(String(one.senderId)) ?? null,
    ...(one.prospect?.phone ? { phone: one.prospect.phone } : {}),
    ...(isWhatsappOwnLine(one.prospect) ? { own: true as const } : {}),
    kind: one.kind,
    ...(one.body ? { text: one.body } : {}),
    ...(media ? { media: { mediaId: media.mediaId, url: media.url, thumbUrl: media.thumbUrl, mime: media.mime, fileName: media.fileName, sizeBytes: media.sizeBytes, width: media.width, height: media.height, durationMs: media.durationMs } } : {}),
  };
}

/** The mirrors of these groups (`…@g.us`), only in spaces of the same owner as the channel's. */
async function mirrorsOf(workspaceId: Types.ObjectId, waIds: readonly string[]): Promise<{ _id: Types.ObjectId; whatsappId: string }[]> {
  if (!waIds.length) return [];
  const spaces = await sameOwnerSpaces(workspaceId);
  return ChatModel.find({ whatsappId: { $in: waIds }, workspaceId: { $in: spaces } }).select('_id whatsappId').lean<{ _id: Types.ObjectId; whatsappId: string }[]>();
}

/**
 * A document the client's group sent, for its PDF in the tab (José 29/12): only from the mirror of one of THIS
 * channel's groups, never deleted. null for anything else: another group's file is not this reader's.
 */
export async function mirrorFileOf(workspaceId: Types.ObjectId, choices: readonly WhatsappChoice[], messageId: string): Promise<NonNullable<Message['media']> | null> {
  if (!Types.ObjectId.isValid(messageId)) return null;
  const mirrors = await mirrorsOf(workspaceId, [...new Set(choices.map((one) => one.group.id))]);
  if (!mirrors.length) return null;
  const found = await MessageModel.findOne({ _id: messageId, chatId: { $in: mirrors.map((one) => one._id) }, deletedAt: null, kind: 'file' }).select('media').lean<Pick<Message, 'media'> | null>();
  return found?.media?.url ? found.media : null;
}

/** The last messages of the client's groups, oldest first, and who wrote; null when no group of it is mirrored. */
export async function readClientGroups(workspaceId: Types.ObjectId, choices: readonly WhatsappChoice[]): Promise<WhatsappGroupView | null> {
  const names = new Map(choices.map((one) => [one.group.id, one.group.name]));
  if (!names.size) return null;
  const mirrors = await mirrorsOf(workspaceId, [...names.keys()]);
  if (!mirrors.length) return null;
  const groupOf = new Map(mirrors.map((one) => [String(one._id), { name: names.get(one.whatsappId) ?? '', key: one.whatsappId }]));
  const found = await MessageModel.find({ chatId: { $in: mirrors.map((one) => one._id) }, deletedAt: null, kind: { $in: SHOWN_KINDS } })
    .sort({ at: -1 })
    .limit(GROUP_LIMIT)
    .select('chatId kind body media at prospect senderId')
    .lean<MirrorMessage[]>();
  const people = await peopleNamesOf(found);
  const messages = found.reverse().map((one) => toGroupMessage(one, groupOf.get(String(one.chatId)) ?? { name: '', key: '' }, people));
  return { messages, people: whatsappGroupPeople(messages) };
}

/**
 * The active members of the space whose phone a mention names, with their Obrix name (José 28/12). A member's phone is
 * kept local or with 51; both read as the same full number. A hidden member and a bot never name anyone.
 */
async function mentionedMembers(workspaceId: Types.ObjectId, mentioned: readonly string[]): Promise<WhatsappGroupPerson[]> {
  const locals = [...new Set(mentioned.filter((one) => toInternationalPhone(one) === one).map(normalizePeruPhone))];
  if (!locals.length) return [];
  const members = await WorkspaceMemberModel.find({ workspaceId, status: 'active', hidden: { $ne: true }, userId: { $exists: true }, phone: { $in: [...locals, ...locals.map((one) => `51${one}`)] } })
    .select('userId phone')
    .lean<{ userId: Types.ObjectId; phone: string }[]>();
  if (!members.length) return [];
  const users = await UserModel.find({ _id: { $in: members.map((one) => one.userId) }, app: { $exists: false } }).select('name').lean<{ _id: Types.ObjectId; name?: string }[]>();
  const nameOf = new Map(users.map((one) => [String(one._id), one.name ?? '']));
  return members.map((one) => ({ name: nameOf.get(String(one.userId)) ?? '', phone: toInternationalPhone(one.phone) }));
}

/**
 * The tab's group with each «@+51…» of a known phone read «@Name»: first the group's own people, then the space's
 * members; an unknown phone stays. Display only, so it runs AFTER the echoes merged (they match on the raw text).
 */
export async function withMentionNames(workspaceId: Types.ObjectId, group: WhatsappGroupView | null): Promise<WhatsappGroupView | null> {
  if (!group) return null;
  const mentioned = [...new Set(group.messages.flatMap((one) => (one.text ? whatsappMentionedPhones(one.text) : [])))];
  if (!mentioned.length) return group;
  const members = await mentionedMembers(workspaceId, mentioned);
  return whatsappGroupWithMentionNames(group, whatsappPhoneNames([group.people, members]));
}

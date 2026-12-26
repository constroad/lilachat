import { Types } from 'mongoose';
import { isWhatsappOwnLine, whatsappGroupPeople, type WhatsappChoice, type WhatsappGroupMessage, type WhatsappGroupView } from '@lilachat/shared';
import { ChatModel, MessageModel, type Message } from '../chatModels.js';
import { toClientMessage } from '../messageView.js';
import { WorkspaceModel } from '../workspaceModels.js';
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
    ...(media ? { media: { mediaId: media.mediaId, url: media.url, thumbUrl: media.thumbUrl, mime: media.mime, fileName: media.fileName, width: media.width, height: media.height, durationMs: media.durationMs } } : {}),
  };
}

/** The last messages of the client's groups, oldest first, and who wrote; null when no group of it is mirrored. */
export async function readClientGroups(workspaceId: Types.ObjectId, choices: readonly WhatsappChoice[]): Promise<WhatsappGroupView | null> {
  const names = new Map(choices.map((one) => [one.group.id, one.group.name]));
  if (!names.size) return null;
  const spaces = await sameOwnerSpaces(workspaceId);
  const mirrors = await ChatModel.find({ whatsappId: { $in: [...names.keys()] }, workspaceId: { $in: spaces } }).select('_id whatsappId').lean<{ _id: Types.ObjectId; whatsappId: string }[]>();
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

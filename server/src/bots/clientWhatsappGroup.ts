import { Types } from 'mongoose';
import { whatsappGroupPeople, type WhatsappChoice, type WhatsappGroupMessage, type WhatsappGroupView } from '@lilachat/shared';
import { ChatModel, MessageModel, type Message } from '../chatModels.js';
import { toClientMessage } from '../messageView.js';
import { WorkspaceModel } from '../workspaceModels.js';

/**
 * What the client's WhatsApp group writes, in its channel's «WhatsApp» tab (José 24/12: only for
 * admins). Obrix does not read the company's number itself: agentes mirrors every group of the lines it holds into a
 * Dali space (`PUT /api/bots/whatsapp/:waId`, `Chat.whatsappId`). The tab reads that mirror only from a space of the
 * SAME owner: a copy kept by anyone else is never shown. The caller checks that the reader is an admin.
 */
const GROUP_LIMIT = 60;
const SHOWN_KINDS: Message['kind'][] = ['text', 'image', 'video', 'file', 'audio', 'location'];

type MirrorMessage = Pick<Message, '_id' | 'chatId' | 'kind' | 'body' | 'media' | 'at' | 'prospect'>;

/** The spaces of the same owner as this one, itself included. */
export async function sameOwnerSpaces(workspaceId: Types.ObjectId): Promise<Types.ObjectId[]> {
  const space = await WorkspaceModel.findById(workspaceId).select('ownerId').lean<{ ownerId: Types.ObjectId } | null>();
  if (!space) return [];
  return (await WorkspaceModel.find({ ownerId: space.ownerId }).select('_id').lean<{ _id: Types.ObjectId }[]>()).map((one) => one._id);
}

function toGroupMessage(one: MirrorMessage, groupName: string): WhatsappGroupMessage {
  const media = one.media ? toClientMessage(one as Message).media : undefined;
  return {
    id: String(one._id),
    group: groupName,
    at: new Date(one.at).toISOString(),
    author: one.prospect?.name ?? null,
    ...(one.prospect?.phone ? { phone: one.prospect.phone } : {}),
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
  const groupOf = new Map(mirrors.map((one) => [String(one._id), names.get(one.whatsappId) ?? '']));
  const found = await MessageModel.find({ chatId: { $in: mirrors.map((one) => one._id) }, deletedAt: null, kind: { $in: SHOWN_KINDS } })
    .sort({ at: -1 })
    .limit(GROUP_LIMIT)
    .select('chatId kind body media at prospect')
    .lean<MirrorMessage[]>();
  const messages = found.reverse().map((one) => toGroupMessage(one, groupOf.get(String(one.chatId)) ?? ''));
  return { messages, people: whatsappGroupPeople(messages) };
}

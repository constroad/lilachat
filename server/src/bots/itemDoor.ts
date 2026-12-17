import { Types } from 'mongoose';
import { availableTo, canManageMembers, itemSettingOf } from '@lilachat/shared';
import { ChatModel } from '../chatModels.js';
import { WorkspaceMemberModel } from '../workspaceModels.js';
import { itemPlaceOf } from './botCommands.js';
import { isClientChat } from './botClients.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';

/**
 * An app's item with its own screen in Obrix (a technical visit, the plant's dispatches): the same door as any
 * command. A space admin turns the item on in «Comandos» and picks the 1:1, the channels, the ⚡ and who.
 */
export type DoorPlace = 'channel' | 'direct' | 'space';
export type ItemDoor = {
  installation: { _id: Types.ObjectId; workspaceId: Types.ObjectId; signingSecret: string; appId: Types.ObjectId };
  app: { _id: Types.ObjectId; name: string; webhookUrl: string };
  place: DoorPlace;
  chatId?: Types.ObjectId;
  chatKind?: string;
};
type DoorInstallation = ItemDoor['installation'] & { botUserId: Types.ObjectId; itemSettings?: Parameters<typeof itemSettingOf>[0]; itemsV2?: boolean };
type DoorChat = NonNullable<Parameters<typeof itemPlaceOf>[0]>;
type Person = { userId: string; spaceAdmin: boolean };

/** Whether the admin's setting of the item lets this person in here: a chat, or the space's ⚡ (no chat). */
function placeOf(shortcut: string, chat: DoorChat | null, installation: DoorInstallation, person: Person, client: boolean): DoorPlace | null {
  const setting = itemSettingOf(installation.itemSettings, 'shortcut', shortcut, !installation.itemsV2);
  const place = itemPlaceOf(chat, installation, client);
  if (!availableTo('shortcut', shortcut, setting, place, person)) return null;
  if (place === 'space') return 'space';
  return place === 'direct' ? 'direct' : 'channel';
}

const validChat = (chatId: unknown): chatId is string => typeof chatId === 'string' && Types.ObjectId.isValid(chatId);

type Asked = { workspaceId: string; chatId: unknown; userId: Types.ObjectId; /** False: never for the space's guests. Who comes by a shared channel is not a member here and never passes. */ guests?: false };
type Comer = { chat: DoorChat | null; person: Person; client: boolean };

/** Who comes, and from which chat; null when they are not an active member of this space, or not in that chat. */
async function comerOf({ workspaceId, chatId, userId, guests }: Asked): Promise<Comer | null> {
  const inChat = validChat(chatId);
  if (!Types.ObjectId.isValid(workspaceId) || (chatId !== undefined && chatId !== '' && !inChat)) return null;
  const [chat, member, client] = await Promise.all([
    inChat ? ChatModel.findOne({ _id: chatId, workspaceId, 'members.userId': userId }).select('_id kind members.userId').lean<DoorChat | null>() : null,
    WorkspaceMemberModel.findOne({ workspaceId, userId, status: 'active' }).select('role').lean(),
    inChat ? isClientChat(chatId) : false,
  ]);
  if ((inChat && !chat) || !member || (guests === false && member.role === 'guest')) return null;
  return { chat, person: { userId: String(userId), spaceAdmin: canManageMembers(member.role) }, client };
}

/** An active member, in this chat (or the space's ⚡ when none is given), where an installed app's item is on for them. */
export async function itemDoorOf(shortcut: string, asked: Asked): Promise<ItemDoor | null> {
  const [comer, apps] = await Promise.all([comerOf(asked), BotAppModel.find({ 'shortcuts.key': shortcut }).select('_id name webhookUrl').lean()]);
  if (!comer || !apps.length) return null;
  const { chat, person, client } = comer;
  const installations = await BotInstallationModel.find({ workspaceId: new Types.ObjectId(asked.workspaceId), appId: { $in: apps.map((app) => app._id) }, revokedAt: { $exists: false } }).select('_id workspaceId signingSecret appId botUserId itemSettings itemsV2').lean<DoorInstallation[]>();
  for (const installation of installations) {
    const app = apps.find((one) => String(one._id) === String(installation.appId));
    const place = app?.webhookUrl ? placeOf(shortcut, chat, installation, person, client) : null;
    if (app?.webhookUrl && place) return { installation, app: { _id: app._id, name: app.name, webhookUrl: app.webhookUrl }, place, ...(chat ? { chatId: chat._id, chatKind: chat.kind } : {}) };
  }
  return null;
}

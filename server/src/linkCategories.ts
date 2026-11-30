import { Types } from 'mongoose';
import { CATEGORY_ACTION_DENIED, categoriesAllowedIn, categoryActionAllowed, MAX_CATEGORY_NAME, MAX_LINK_CATEGORIES, type CategoryAction, type LinkCard, type LinkCategory, type LinkNoteItem } from '@lilachat/shared';
import { ChatModel, MessageModel, type Chat, type Message } from './chatModels.js';
import { resumeLinkSorting } from './linkSorting.js';

/**
 * What a person does with the categories of a chat (José, 18/11: Lila picks,
 * the person corrects): see the links, move one, create, rename, and merge one
 * category into another (or into «Sin categoría»). Since 30/11 any notes chat,
 * 1:1 or channel (`chatCategories.ts` in shared): in a channel only its admins
 * create, rename or merge; every member sees and moves.
 */
export type OpResult<T = object> = ({ ok: true; members: string[] } & T) | { ok: false; status: 400 | 403 | 404 | 409; message: string };

const NOT_FOUND = { ok: false as const, status: 404 as const, message: 'No encontramos ese chat.' };
const LIST_LIMIT = 1000;

type CategoriesChat = Pick<Chat, '_id' | 'kind' | 'channel' | 'encrypted' | 'members' | 'linkSorting'>;
type Access = { chat: CategoriesChat; may: (action: CategoryAction) => boolean };

/** Only a member, and only where categories exist; `may` answers with the member's role in the chat. */
async function categoriesChatOf(chatId: string, userId: Types.ObjectId): Promise<Access | null> {
  if (!Types.ObjectId.isValid(chatId)) return null;
  const chat = await ChatModel.findOne({ _id: chatId, 'members.userId': userId }).select('kind channel encrypted linkSorting members.userId members.role').lean<CategoriesChat | null>();
  if (!chat || !categoriesAllowedIn(chat)) return null;
  const role = chat.members.find((member) => String(member.userId) === String(userId))?.role;
  return { chat, may: (action) => categoryActionAllowed({ chat, role, action }) };
}

const denied = (action: CategoryAction) => ({ ok: false as const, status: 403 as const, message: CATEGORY_ACTION_DENIED[action] });

const membersOf = (chat: CategoriesChat) => chat.members.map((member) => String(member.userId));
const categoriesOf = (chat: CategoriesChat): LinkCategory[] => (chat.linkSorting?.categories ?? []).map((category) => ({ id: String(category._id), name: category.name }));

function cleanName(raw: unknown): string | null {
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim();
  return name && name.length <= MAX_CATEGORY_NAME ? name : null;
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const taken = (chat: CategoriesChat, name: string, except?: string) => categoriesOf(chat).some((category) => category.id !== except && fold(category.name) === fold(name));

/** `canEdit`: whether this member may create, rename or merge (the screens hide what they may not). */
export async function listLinks(chatId: string, userId: Types.ObjectId): Promise<OpResult<{ enabled: boolean; canEdit: boolean; categories: LinkCategory[]; items: LinkNoteItem[] }>> {
  const access = await categoriesChatOf(chatId, userId);
  if (!access) return NOT_FOUND;
  const { chat } = access;
  // Every link of the chat, even one Lila has not read yet (José 30/11: the 1:1 showed none).
  if (chat.linkSorting?.enabled) await resumeLinkSorting(String(chat._id));
  const messages = await MessageModel.find({ chatId: chat._id, 'link.url': { $exists: true }, deletedAt: { $exists: false } })
    .sort({ seq: -1 })
    .limit(LIST_LIMIT)
    .select('seq at link')
    .lean<Pick<Message, 'seq' | 'at' | 'link'>[]>();
  const items = messages.map((message) => ({ seq: message.seq, at: new Date(message.at).toISOString(), link: message.link as LinkCard }));
  return { ok: true, members: membersOf(chat), enabled: Boolean(chat.linkSorting?.enabled), canEdit: access.may('edit'), categories: categoriesOf(chat), items };
}

export async function createCategory(chatId: string, userId: Types.ObjectId, rawName: unknown): Promise<OpResult<{ category: LinkCategory }>> {
  const access = await categoriesChatOf(chatId, userId);
  if (!access) return NOT_FOUND;
  if (!access.may('edit')) return denied('edit');
  const { chat } = access;
  const name = cleanName(rawName);
  if (!name) return { ok: false, status: 400, message: `El nombre va de 1 a ${MAX_CATEGORY_NAME} letras.` };
  if (taken(chat, name)) return { ok: false, status: 409, message: 'Ya tienes una categoría con ese nombre.' };
  if (categoriesOf(chat).length >= MAX_LINK_CATEGORIES) return { ok: false, status: 409, message: `Llegaste a ${MAX_LINK_CATEGORIES} categorías: une dos antes de crear otra.` };
  const _id = new Types.ObjectId();
  await ChatModel.updateOne({ _id: chat._id }, { $push: { 'linkSorting.categories': { _id, name, by: 'user' } } });
  return { ok: true, members: membersOf(chat), category: { id: String(_id), name } };
}

export async function renameCategory(chatId: string, userId: Types.ObjectId, categoryId: string, rawName: unknown): Promise<OpResult> {
  const access = await categoriesChatOf(chatId, userId);
  if (!access || !categoriesOf(access.chat).some((category) => category.id === categoryId)) return NOT_FOUND;
  if (!access.may('edit')) return denied('edit');
  const { chat } = access;
  const name = cleanName(rawName);
  if (!name) return { ok: false, status: 400, message: `El nombre va de 1 a ${MAX_CATEGORY_NAME} letras.` };
  if (taken(chat, name, categoryId)) return { ok: false, status: 409, message: 'Ya tienes una categoría con ese nombre.' };
  await ChatModel.updateOne({ _id: chat._id, 'linkSorting.categories._id': new Types.ObjectId(categoryId) }, { $set: { 'linkSorting.categories.$.name': name, 'linkSorting.categories.$.by': 'user' } });
  return { ok: true, members: membersOf(chat) };
}

/** «Unir con…»: its links go to `into` (`null` = «Sin categoría»), the category goes away, and each moved card is returned for the bubbles. */
export async function mergeCategory(chatId: string, userId: Types.ObjectId, categoryId: string, into: string | null): Promise<OpResult<{ moved: { seq: number; link: LinkCard }[] }>> {
  const access = await categoriesChatOf(chatId, userId);
  const ids = access ? categoriesOf(access.chat).map((category) => category.id) : [];
  if (!access || !ids.includes(categoryId) || (into !== null && (!ids.includes(into) || into === categoryId))) return NOT_FOUND;
  if (!access.may('edit')) return denied('edit');
  const { chat } = access;
  const affected = await MessageModel.find({ chatId: chat._id, 'link.categoryId': categoryId }).select('seq link').lean<Pick<Message, 'seq' | 'link'>[]>();
  await MessageModel.updateMany({ chatId: chat._id, 'link.categoryId': categoryId }, { $set: { 'link.categoryId': into, 'link.categoryBy': 'user' } });
  await ChatModel.updateOne({ _id: chat._id }, { $pull: { 'linkSorting.categories': { _id: new Types.ObjectId(categoryId) } } });
  const moved = affected.map((message) => ({ seq: message.seq, link: { ...(message.link as LinkCard), categoryId: into, categoryBy: 'user' as const } }));
  return { ok: true, members: membersOf(chat), moved };
}

/** «Mover»: the person's choice, which Lila never changes again. */
export async function moveLink(chatId: string, userId: Types.ObjectId, seq: number, categoryId: string | null): Promise<OpResult<{ link: LinkCard }>> {
  const access = await categoriesChatOf(chatId, userId);
  if (!access || (categoryId !== null && !categoriesOf(access.chat).some((category) => category.id === categoryId))) return NOT_FOUND;
  if (!access.may('assign')) return denied('assign');
  const { chat } = access;
  const message = await MessageModel.findOneAndUpdate(
    { chatId: chat._id, seq, 'link.url': { $exists: true }, deletedAt: { $exists: false } },
    { $set: { 'link.categoryId': categoryId, 'link.categoryBy': 'user' } },
    { returnDocument: 'after', projection: { link: 1 } }
  ).lean<Pick<Message, 'link'> | null>();
  if (!message?.link) return { ok: false, status: 404, message: 'Ese mensaje no tiene un enlace guardado.' };
  return { ok: true, members: membersOf(chat), link: message.link };
}

/** Whether a member may ask to read a link again («Reintentar»). */
export async function canRefreshLink(chatId: string, userId: Types.ObjectId, seq: number): Promise<boolean> {
  const chat = (await categoriesChatOf(chatId, userId))?.chat;
  return Boolean(chat?.linkSorting?.enabled && (await MessageModel.exists({ chatId: chat._id, seq, 'link.url': { $exists: true } })));
}

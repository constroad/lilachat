import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import type { LinkCard } from '@lilachat/shared';
import { startTestMongo } from './testMongo.js';
import { buildApp } from './app.js';
import { UserModel } from './models.js';
import { ChatModel, MessageModel } from './chatModels.js';
import { signSession } from './sessions.js';
import { configureLinkSorting, drainLinkSorting } from './linkSorting.js';

/** José 30/11: IA Links' categories in any 1:1 and in a channel; in a channel admins configure and members use them. */
let mongo: MongoMemoryServer;
let admin: Types.ObjectId;
let member: Types.ObjectId;
const tokens: Record<'admin' | 'member' | 'stranger', string> = { admin: '', member: '', stranger: '' };
const app = buildApp();
const call = (who: keyof typeof tokens, method: 'get' | 'post' | 'put' | 'patch', url: string, body: object = {}) =>
  method === 'get' ? request(app).get(url).set('Authorization', `Bearer ${tokens[who]}`) : request(app)[method](url).set('Authorization', `Bearer ${tokens[who]}`).send(body);
const card = (categoryId: string | null = null): LinkCard => ({ url: 'https://www.instagram.com/reel/a/', platform: 'instagram', format: 'reel', status: 'ready', author: 'Capi', categoryId, categoryBy: 'lila' });

async function chatWithLink(fields: object): Promise<string> {
  const chat = await ChatModel.create({ members: [{ userId: admin, role: 'admin' }, { userId: member, role: 'member' }], lastSeq: 1, ...fields });
  await MessageModel.create({ chatId: chat._id, seq: 1, senderId: member, clientKey: 'a', body: 'https://www.instagram.com/reel/a/', link: card(), at: new Date('2026-11-29T10:00:00Z') });
  return String(chat._id);
}

const channelFields = (categories: { _id: Types.ObjectId; name: string; by: 'user' }[] = []) => ({
  kind: 'group',
  name: 'obra-norte',
  workspaceId: new Types.ObjectId(),
  channel: { visibility: 'public' },
  linkSorting: { enabled: true, categories },
});

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_chat_categories_test'));
  configureLinkSorting({
    readCard: async (url) => ({ url, platform: 'instagram', format: 'reel', status: 'ready', author: 'Capi' }),
    classifier: { classify: async () => ({ ok: true, categoryId: null }), propose: async () => ({ ok: true, names: [] }) },
    emit: () => undefined,
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await drainLinkSorting();
  await Promise.all([UserModel.deleteMany({}), ChatModel.deleteMany({}), MessageModel.deleteMany({})]);
  admin = (await UserModel.create({ phone: '900000011', name: 'José' }))._id;
  member = (await UserModel.create({ phone: '900000012', name: 'Ana' }))._id;
  const stranger = (await UserModel.create({ phone: '900000013', name: 'Luis' }))._id;
  tokens.admin = signSession({ userId: String(admin), deviceId: 'd1', email: 'a' });
  tokens.member = signSession({ userId: String(member), deviceId: 'd2', email: 'b' });
  tokens.stranger = signSession({ userId: String(stranger), deviceId: 'd3', email: 'c' });
});

describe('a 1:1', () => {
  it('starts off, and either of the two turns it on and edits the categories', async () => {
    const chatId = await chatWithLink({ kind: 'direct' });
    expect((await call('member', 'get', `/api/chats/${chatId}/links`)).body).toMatchObject({ enabled: false, canEdit: true });
    expect((await call('member', 'put', `/api/chats/${chatId}/link-sorting`, { enabled: true, seed: ['Recetas'] })).status).toBe(200);
    expect((await ChatModel.findById(chatId).lean())!.linkSorting).toMatchObject({ enabled: true, categories: [expect.objectContaining({ name: 'Recetas' })] });
    expect((await call('admin', 'post', `/api/chats/${chatId}/link-categories`, { name: 'Viajes' })).status).toBe(200);
    expect((await call('admin', 'get', `/api/chats/${chatId}/detail`)).body.linksSorted).toBe(true);
  });

  it('lists every link already in the chat as soon as it is switched on, plain text included (José 30/11)', async () => {
    const chatId = await chatWithLink({ kind: 'direct' });
    await MessageModel.create({ chatId, seq: 2, senderId: admin, clientKey: 'b', body: 'mira https://www.youtube.com/watch?v=x', at: new Date('2026-11-29T11:00:00Z') });
    await MessageModel.create({ chatId, seq: 3, senderId: member, clientKey: 'c', body: 'www.tiktok.com/@capi/video/1', at: new Date('2026-11-29T12:00:00Z') });
    expect((await call('admin', 'put', `/api/chats/${chatId}/link-sorting`, { enabled: true })).status).toBe(200);
    expect((await call('member', 'get', `/api/chats/${chatId}/links`)).body.items.map((one: { seq: number }) => one.seq)).toEqual([3, 2, 1]);
    await drainLinkSorting();
    expect((await call('member', 'get', `/api/chats/${chatId}/links`)).body.items.map((one: { link: LinkCard }) => one.link.status)).toEqual(['ready', 'ready', 'ready']);
  });

  it('is refused in a secret 1:1 and in a plain group', async () => {
    const secret = await chatWithLink({ kind: 'direct', encrypted: true });
    const group = await chatWithLink({ kind: 'group', name: 'Familia' });
    expect((await call('admin', 'put', `/api/chats/${secret}/link-sorting`, { enabled: true })).status).toBe(409);
    expect((await call('admin', 'put', `/api/chats/${group}/link-sorting`, { enabled: true })).status).toBe(409);
    expect((await call('admin', 'get', `/api/chats/${group}/links`)).status).toBe(404);
  });
});

describe('a channel', () => {
  it('lets only its admins switch it', async () => {
    const chatId = await chatWithLink({ ...channelFields(), linkSorting: undefined });
    expect((await call('member', 'put', `/api/chats/${chatId}/link-sorting`, { enabled: true })).status).toBe(403);
    expect((await ChatModel.findById(chatId).lean())!.linkSorting).toBeUndefined();
    expect((await call('admin', 'put', `/api/chats/${chatId}/link-sorting`, { enabled: true })).status).toBe(200);
    expect((await ChatModel.findById(chatId).lean())!.linkSorting?.enabled).toBe(true);
  });

  it('stores the categories in the chat; admins edit them and members only move links', async () => {
    const ventas = new Types.ObjectId();
    const chatId = await chatWithLink(channelFields([{ _id: ventas, name: 'Ventas', by: 'user' }]));
    expect((await call('member', 'get', `/api/chats/${chatId}/links`)).body).toMatchObject({ enabled: true, canEdit: false, categories: [{ id: String(ventas), name: 'Ventas' }] });
    expect((await call('admin', 'get', `/api/chats/${chatId}/links`)).body.canEdit).toBe(true);
    expect((await call('member', 'post', `/api/chats/${chatId}/link-categories`, { name: 'Obra' })).status).toBe(403);
    expect((await call('member', 'patch', `/api/chats/${chatId}/link-categories/${ventas}`, { name: 'Compras' })).status).toBe(403);
    expect((await call('member', 'post', `/api/chats/${chatId}/link-categories/${ventas}/merge`, { into: null })).status).toBe(403);
    expect((await call('member', 'put', `/api/chats/${chatId}/messages/1/link-category`, { categoryId: String(ventas) })).status).toBe(200);
    expect((await MessageModel.findOne({ chatId, seq: 1 }).lean())?.link).toMatchObject({ categoryId: String(ventas), categoryBy: 'user' });
    expect((await call('admin', 'patch', `/api/chats/${chatId}/link-categories/${ventas}`, { name: 'Compras' })).status).toBe(200);
    expect((await ChatModel.findById(chatId).lean())!.linkSorting!.categories.map((category) => category.name)).toEqual(['Compras']);
  });
});

describe('someone outside the chat', () => {
  it('is refused everything', async () => {
    const chatId = await chatWithLink(channelFields());
    expect((await call('stranger', 'get', `/api/chats/${chatId}/links`)).status).toBe(404);
    expect((await call('stranger', 'put', `/api/chats/${chatId}/link-sorting`, { enabled: false })).status).toBe(404);
    expect((await call('stranger', 'post', `/api/chats/${chatId}/link-categories`, { name: 'X' })).status).toBe(404);
    expect((await call('stranger', 'put', `/api/chats/${chatId}/messages/1/link-category`, { categoryId: null })).status).toBe(404);
    expect((await ChatModel.findById(chatId).lean())!.linkSorting?.enabled).toBe(true);
  });
});

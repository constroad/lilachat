import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { startTestMongo } from './testMongo.js';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { buildApp } from './app.js';
import { UserModel } from './models.js';
import { ChatModel, MessageModel, type Message } from './chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from './workspaceModels.js';
import { signSession } from './sessions.js';

/** «Medios» (pending 38): photos, videos, documents and links of all my chats, newest first. */
let mongo: MongoMemoryServer;
let me: Types.ObjectId;
let ana: Types.ObjectId;
let directChat: Types.ObjectId;
let secret: Types.ObjectId;
let spaceChat: Types.ObjectId;
let foreign: Types.ObjectId;
let spaceId: Types.ObjectId;
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x' })}` });
const app = buildApp({});
let seq = 0;
const message = (chatId: Types.ObjectId, kind: Message['kind'], at: string, extra: Partial<Message> = {}): Partial<Message> => ({ chatId, seq: (seq += 1), senderId: ana, clientKey: `k${seq}`, kind, at: new Date(at), ...extra });

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_media_library'));
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([UserModel.deleteMany({}), ChatModel.deleteMany({}), MessageModel.deleteMany({}), WorkspaceModel.deleteMany({}), WorkspaceMemberModel.deleteMany({})]);
  [me, ana] = (await UserModel.create([{ phone: '902049935', name: 'José' }, { phone: '987654321', name: 'Ana Torres' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId];
  seq = 0;
  const members = [{ userId: me, role: 'admin' as const }, { userId: ana, role: 'member' as const }];
  spaceId = new Types.ObjectId();
  await WorkspaceModel.create({ _id: spaceId, name: 'QA Obra', ownerId: me, joinCode: 'QAOB-7K3P' });
  await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: me, phone: '902049935', role: 'owner', status: 'active' });
  directChat = (await ChatModel.create({ kind: 'direct', members, lastSeq: 9 }))._id;
  secret = (await ChatModel.create({ kind: 'direct', members, encrypted: true, lastSeq: 1 }))._id;
  spaceChat = (await ChatModel.create({ kind: 'group', name: 'planta', workspaceId: spaceId, members, lastSeq: 1 }))._id;
  foreign = (await ChatModel.create({ kind: 'group', name: 'Ajeno', members: [{ userId: ana, role: 'admin' as const }], lastSeq: 1 }))._id;
  await MessageModel.insertMany([
    message(directChat, 'image', '2026-10-20T10:00:00Z', { media: { mediaId: 'm1', url: '/files/a.jpg', thumbUrl: '/files/a-t.jpg', mime: 'image/jpeg' } }),
    message(directChat, 'image', '2026-10-21T10:00:00Z', { media: { mediaId: 'm2', url: '/files/b.jpg', mime: 'image/jpeg' } }),
    message(directChat, 'image', '2026-10-21T11:00:00Z', { media: { mediaId: 'm3', url: '/files/c.jpg' }, deletedAt: new Date() }),
    message(directChat, 'video', '2026-10-19T10:00:00Z', { media: { mediaId: 'v1', url: '/files/v.mp4', mime: 'video/mp4' } }),
    message(directChat, 'file', '2026-10-18T10:00:00Z', { media: { mediaId: 'f1', url: '/files/f.pdf', mime: 'application/pdf', fileName: 'Informe.pdf', sizeBytes: 2048 } }),
    message(directChat, 'audio', '2026-10-18T11:00:00Z', { media: { mediaId: 'a1', url: '/files/n.m4a', mime: 'audio/mp4' } }),
    message(directChat, 'text', '2026-10-17T10:00:00Z', { body: 'Mira esto https://constroad.com/obra y avisa' }),
    message(directChat, 'text', '2026-10-17T11:00:00Z', { body: 'sin enlace' }),
    message(secret, 'image', '2026-10-21T12:00:00Z', { envelope: { v: 1, nonce: 'n', ciphertext: 'c' } }),
    message(spaceChat, 'image', '2026-10-21T13:00:00Z', { media: { mediaId: 's1', url: '/files/s.jpg' } }),
    message(foreign, 'image', '2026-10-21T14:00:00Z', { media: { mediaId: 'x1', url: '/files/x.jpg' } }),
  ]);
});

const library = async (query: string) => (await request(app).get(`/api/media/library?${query}`).set(auth(me)).expect(200)).body as { items: Record<string, unknown>[]; hasMore: boolean };

describe('GET /api/media/library', () => {
  it('my personal photos, newest first, with absolute URLs and the chat they came from; never a deleted one, a secret chat or a chat I am not in', async () => {
    const { items } = await library('type=photos');
    expect(items.map((item) => (item.media as { url: string }).url.split('/').pop())).toEqual(['b.jpg', 'a.jpg']);
    expect(items[0]).toMatchObject({ chatId: String(directChat), kind: 'image', chat: { kind: 'direct', phone: '987654321' } });
    // Served through `toClientMessage`, which makes it absolute where LILA_PUBLIC_URL is set.
    expect(String((items[0]!.media as { url: string }).url)).toMatch(/\/files\/b\.jpg$/);
  });

  it('videos, documents (a voice note is not one) and links each in their tab', async () => {
    expect((await library('type=videos')).items.map((item) => item.kind)).toEqual(['video']);
    const files = (await library('type=files')).items;
    expect(files.map((item) => (item.media as { fileName?: string }).fileName)).toEqual(['Informe.pdf']);
    const links = (await library('type=links')).items;
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ kind: 'text', link: 'https://constroad.com/obra' });
  });

  it('inside a space, only that space; someone outside the space gets nothing', async () => {
    expect((await library(`type=photos&workspace=${spaceId}`)).items.map((item) => item.chatId)).toEqual([String(spaceChat)]);
    const outsider = await request(app).get(`/api/media/library?type=photos&workspace=${spaceId}`).set(auth(ana)).expect(404);
    expect(outsider.body.items).toBeUndefined();
  });

  it('pages back with «before»', async () => {
    const first = await library('type=photos&limit=1');
    expect(first).toMatchObject({ hasMore: true });
    const second = await library(`type=photos&limit=1&before=${encodeURIComponent(String(first.items[0]!.at))}`);
    expect(second.items.map((item) => (item.media as { url: string }).url.split('/').pop())).toEqual(['a.jpg']);
  });

  it('«Todo» brings photos, videos, documents and links together, newest first; never a voice note or plain text (pending 6)', async () => {
    const all = (await library('type=all')).items;
    expect(all.map((item) => item.kind)).toEqual(['image', 'image', 'video', 'file', 'text']);
  });

  it('the search finds by file name, caption or link, in any tab; a one-letter search does not filter (pending 6)', async () => {
    expect((await library('type=all&q=informe')).items.map((item) => (item.media as { fileName?: string } | undefined)?.fileName)).toEqual(['Informe.pdf']);
    expect((await library('type=links&q=constroad.com')).items).toHaveLength(1);
    expect((await library('type=photos&q=informe')).items).toEqual([]);
    // Regex characters are text, not a pattern.
    expect((await library('type=all&q=.*')).items).toEqual([]);
    expect((await library('type=all&q=i')).items).toHaveLength(5);
  });
});


type SharedPage = { items: Record<string, unknown>[]; hasMore: boolean; counts?: { media: number; docs: number; links: number } };
const shared = async (chatId: Types.ObjectId, query: string, as = me) => (await request(app).get(`/api/media/chat/${chatId}?${query}`).set(auth(as)).expect(200)).body as SharedPage;
const fileOf = (item: Record<string, unknown>) => (item.media as { url: string }).url.split('/').pop();

/**
 * José 12/12: the Media tab of a chat showed only what the open conversation had loaded, and
 * the rest appeared after scrolling it. Like WhatsApp and Telegram, it is the whole chat, from the server.
 */
describe('GET /api/media/chat/:chatId', () => {
  it('the photos and videos of THAT chat, newest first, with the real count of each tab; never a deleted one or a voice note', async () => {
    const page = await shared(directChat, 'tab=media');
    expect(page.items.map(fileOf)).toEqual(['b.jpg', 'a.jpg', 'v.mp4']);
    expect(page.items[0]).toMatchObject({ chatId: String(directChat), kind: 'image' });
    expect(page.counts).toEqual({ media: 3, docs: 1, links: 1 });
  });

  it('documents and links in their tabs', async () => {
    expect((await shared(directChat, 'tab=docs')).items.map((item) => (item.media as { fileName?: string }).fileName)).toEqual(['Informe.pdf']);
    expect((await shared(directChat, 'tab=links')).items).toMatchObject([{ kind: 'text', link: 'https://constroad.com/obra' }]);
  });

  it('pages back with «before», and only the first page brings the counts', async () => {
    const first = await shared(directChat, 'tab=media&limit=2');
    expect(first).toMatchObject({ hasMore: true });
    const second = await shared(directChat, `tab=media&limit=2&before=${encodeURIComponent(String(first.items[1]!.at))}`);
    expect(second.items.map(fileOf)).toEqual(['v.mp4']);
    expect(second).toMatchObject({ hasMore: false });
    expect(second.counts).toBeUndefined();
  });

  it('what I cleared from the chat stays cleared here too', async () => {
    await ChatModel.updateOne({ _id: directChat, 'members.userId': me }, { $set: { 'members.$.borradoHasta': 2 } });
    const page = await shared(directChat, 'tab=media');
    expect(page.items.map(fileOf)).toEqual(['v.mp4']);
    expect(page.counts?.media).toBe(1);
  });

  it('an app album (Inframaq in #planta) shows each of its photos and videos, and counts them one by one', async () => {
    await MessageModel.create(message(directChat, 'text', '2026-10-22T10:00:00Z', { body: '2 fotos', files: [{ url: 'https://lila.constroad.com/u3-salida.jpg', mime: 'image/jpeg' }, { url: 'https://lila.constroad.com/u3-carga.mp4', thumbUrl: 'https://lila.constroad.com/u3-carga.jpg', mime: 'video/mp4', name: 'Carga' }] }));
    const page = await shared(directChat, 'tab=media');
    expect(page.items.slice(0, 2)).toMatchObject([
      { kind: 'image', fileIndex: 0, media: { url: 'https://lila.constroad.com/u3-salida.jpg', mime: 'image/jpeg' } },
      { kind: 'video', fileIndex: 1, media: { url: 'https://lila.constroad.com/u3-carga.mp4', thumbUrl: 'https://lila.constroad.com/u3-carga.jpg', mime: 'video/mp4', fileName: 'Carga' } },
    ]);
    expect(page.counts).toEqual({ media: 5, docs: 1, links: 1 });
  });

  it('a chat I am not in is refused; a secret chat has nothing the server can show', async () => {
    await request(app).get(`/api/media/chat/${foreign}?tab=media`).set(auth(me)).expect(403);
    await request(app).get('/api/media/chat/not-an-id?tab=media').set(auth(me)).expect(403);
    expect(await shared(secret, 'tab=media')).toEqual({ items: [], hasMore: false, counts: { media: 0, docs: 0, links: 0 } });
  });
});

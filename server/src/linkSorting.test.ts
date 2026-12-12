import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import type { LinkCard, LinkCategory } from '@lilachat/shared';
import { startTestMongo } from './testMongo.js';
import { UserModel } from './models.js';
import { ChatModel, MessageModel } from './chatModels.js';
import { sendMessage } from './chatService.js';
import { configureLinkSorting, drainLinkSorting, queueLinkSorting, setLinkSorting, sortLinkMessage } from './linkSorting.js';
import { listLinks } from './linkCategories.js';
import { buildLinkClassifier, type ClassifyOutcome, type LinkClassifier } from './linkClassifier.js';

/** José 18/11: a notes chat of saved links, sorted by category by Lila. */
let mongo: MongoMemoryServer;
let me: Types.ObjectId;
let notesId: string;

const readCard = vi.fn(async (url: string): Promise<LinkCard> => ({ url: url.split('?')[0]!, platform: 'instagram', format: 'reel', status: 'ready', author: 'Capi (@capi.al.grano)', text: 'Kokoro: voz de estudio en local' }));
let classifyAnswer: ClassifyOutcome = { ok: true, categoryId: null };
const classify = vi.fn(async (_card: LinkCard, categories: readonly LinkCategory[]): Promise<ClassifyOutcome> => {
  if (classifyAnswer.ok && classifyAnswer.categoryId === 'FIRST') return { ok: true, categoryId: categories[0]?.id ?? null };
  return classifyAnswer;
});
const propose = vi.fn(async () => ({ ok: true as const, names: ['Video, voz e imagen', 'Publicidad y ventas'] }));
const classifier: LinkClassifier = { classify, propose };
const emitted: { event: string; frame: unknown }[] = [];

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_link_sorting_test'));
  configureLinkSorting({ readCard, classifier, emit: (_members, event, frame) => void emitted.push({ event, frame }) });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([UserModel.deleteMany({}), ChatModel.deleteMany({}), MessageModel.deleteMany({})]);
  vi.clearAllMocks();
  emitted.length = 0;
  classifyAnswer = { ok: true, categoryId: 'FIRST' };
  me = (await UserModel.create({ phone: '900000001', name: 'José' }))._id;
  notesId = String((await ChatModel.create({ kind: 'notas', name: 'IA links', members: [{ userId: me, role: 'admin' }], lastSeq: 0 }))._id);
});

let keys = 0;
async function save(body: string, chatId = notesId) {
  const { message } = await sendMessage({ chatId, senderId: me, clientKey: `k${(keys += 1)}`, body });
  queueLinkSorting(message);
  await drainLinkSorting();
  return MessageModel.findOne({ chatId, seq: message.seq }).lean();
}

describe('saving a link in a notes chat', () => {
  it('does nothing while the switch is off', async () => {
    expect((await save('https://www.instagram.com/reel/abc/'))?.link).toBeUndefined();
    expect(readCard).not.toHaveBeenCalled();
  });

  it('stores the card and the category Lila chose, and tells the members', async () => {
    await setLinkSorting({ chatId: notesId, userId: me, enabled: true, seed: ['Video, voz e imagen'] });
    await drainLinkSorting();
    const saved = await save('https://www.instagram.com/reel/abc/?igsh=xyz');
    const chat = await ChatModel.findById(notesId).lean();
    expect(saved?.link).toMatchObject({ url: 'https://www.instagram.com/reel/abc/', status: 'ready', author: 'Capi (@capi.al.grano)', categoryId: String(chat!.linkSorting!.categories[0]!._id), categoryBy: 'lila' });
    expect(emitted.some((one) => one.event === 'msg.link')).toBe(true);
  });

  it('ignores a message without a link and a chat without categories (José 30/11: a 1:1 sorts, a plain group does not)', async () => {
    await setLinkSorting({ chatId: notesId, userId: me, enabled: true, seed: ['Video'] });
    expect((await save('solo una nota'))?.link).toBeUndefined();
    const other = await UserModel.create({ phone: '900000002', name: 'Ana' });
    const group = await ChatModel.create({ kind: 'group', name: 'Familia', members: [{ userId: me }, { userId: other._id }], lastSeq: 0, linkSorting: { enabled: true, categories: [] } });
    expect((await save('https://www.instagram.com/reel/abc/', String(group._id)))?.link).toBeUndefined();
    const direct = await ChatModel.create({ kind: 'direct', members: [{ userId: me }, { userId: other._id }], lastSeq: 0, linkSorting: { enabled: true, categories: [] } });
    expect((await save('https://www.instagram.com/reel/abc/', String(direct._id)))?.link).toMatchObject({ status: 'ready' });
  });

  it('creates the category Lila proposes when none fits', async () => {
    await setLinkSorting({ chatId: notesId, userId: me, enabled: true, seed: ['Video'] });
    classifyAnswer = { ok: true, categoryId: null, newCategory: 'Finanzas personales' };
    const saved = await save('https://www.instagram.com/reel/abc/');
    const chat = await ChatModel.findById(notesId).lean();
    const created = chat!.linkSorting!.categories.find((category) => category.name === 'Finanzas personales');
    expect(created).toMatchObject({ by: 'lila' });
    expect(saved?.link?.categoryId).toBe(String(created!._id));
  });

  it('keeps the card «Sin categoría» when the classifier has no key', async () => {
    await setLinkSorting({ chatId: notesId, userId: me, enabled: true, seed: ['Video'] });
    classifyAnswer = { ok: false, reason: 'not_configured' };
    const saved = await save('https://www.instagram.com/reel/abc/');
    expect(saved?.link).toMatchObject({ status: 'ready', categoryId: null });
  });

  it('does not classify an unreadable link, and marks it', async () => {
    await setLinkSorting({ chatId: notesId, userId: me, enabled: true, seed: ['Video'] });
    // The switch queues a backfill; under load it could read the new link first and take the mocked card.
    await drainLinkSorting();
    readCard.mockResolvedValueOnce({ url: 'https://www.instagram.com/p/x/', platform: 'instagram', format: 'post', status: 'unreadable' });
    const saved = await save('https://www.instagram.com/p/x/');
    expect(saved?.link).toMatchObject({ status: 'unreadable', categoryId: null });
    expect(classify).not.toHaveBeenCalled();
  });
});

describe('switching it on', () => {
  it('sorts the links already in the chat with the seed categories', async () => {
    const { message } = await sendMessage({ chatId: notesId, senderId: me, clientKey: 'old', body: 'mira https://www.instagram.com/reel/old/' });
    await setLinkSorting({ chatId: notesId, userId: me, enabled: true, seed: ['Video, voz e imagen', 'Publicidad y ventas'] });
    await drainLinkSorting();
    const chat = await ChatModel.findById(notesId).lean();
    expect(chat!.linkSorting!.categories.map((category) => category.name)).toEqual(['Video, voz e imagen', 'Publicidad y ventas']);
    expect((await MessageModel.findOne({ chatId: notesId, seq: message.seq }).lean())?.link?.categoryBy).toBe('lila');
    expect(propose).not.toHaveBeenCalled();
  });

  it('asks Lila for categories when the chat has none', async () => {
    await sendMessage({ chatId: notesId, senderId: me, clientKey: 'old', body: 'https://www.instagram.com/reel/old/' });
    await setLinkSorting({ chatId: notesId, userId: me, enabled: true });
    await drainLinkSorting();
    expect(propose).toHaveBeenCalledTimes(1);
    expect((await ChatModel.findById(notesId).lean())!.linkSorting!.categories.map((category) => category.name)).toEqual(['Video, voz e imagen', 'Publicidad y ventas']);
  });

  it('refuses a chat without categories (a plain group, a secret 1:1), or of someone else', async () => {
    const other = await UserModel.create({ phone: '900000002', name: 'Ana' });
    const group = await ChatModel.create({ kind: 'group', name: 'Familia', members: [{ userId: me, role: 'admin' }, { userId: other._id }], lastSeq: 0 });
    const secret = await ChatModel.create({ kind: 'direct', encrypted: true, members: [{ userId: me }, { userId: other._id }], lastSeq: 0 });
    expect(await setLinkSorting({ chatId: String(group._id), userId: me, enabled: true })).toMatchObject({ ok: false, status: 409 });
    expect(await setLinkSorting({ chatId: String(secret._id), userId: me, enabled: true })).toMatchObject({ ok: false, status: 409 });
    expect(await setLinkSorting({ chatId: notesId, userId: other._id, enabled: true })).toMatchObject({ ok: false, status: 404 });
  });
});

/**
 * José 30/11, «Todavía no hay enlaces guardados» in his 1:1 with links: the view
 * only lists messages with a stored card, and the backfill stored none until it
 * had read every link over the network (and lost them all on a restart).
 */
describe('switching it on in a 1:1 that already has links', () => {
  let directId: string;
  const BODIES = ['mira https://www.instagram.com/reel/uno/', 'receta www.youtube.com/watch?v=dos', 'el local https://maps.app.goo.gl/tres y avisas', 'https://www.tiktok.com/@capi/video/4'];

  beforeEach(async () => {
    const other = await UserModel.create({ phone: '900000003', name: 'Aracely' });
    directId = String((await ChatModel.create({ kind: 'direct', members: [{ userId: me }, { userId: other._id }], lastSeq: 0 }))._id);
    for (const body of BODIES) await sendMessage({ chatId: directId, senderId: me, clientKey: `d${(keys += 1)}`, body });
  });

  afterEach(() => configureLinkSorting({ readCard, classifier }));

  it('lists the 3 plain-text links and the bare link (its preview) at once, before the network answers', async () => {
    let release: () => void = () => undefined;
    const network = new Promise<void>((resolve) => (release = resolve));
    configureLinkSorting({ readCard: async (url) => (await network, readCard(url)) });
    await setLinkSorting({ chatId: directId, userId: me, enabled: true });
    const listed = await listLinks(directId, me);
    expect(listed.ok && listed.items.map((one) => one.link.status)).toEqual(['pending', 'pending', 'pending', 'pending']);
    expect(listed.ok && listed.items.every((one) => one.link.categoryId === null)).toBe(true);
    expect(listed.ok && listed.items.map((one) => one.link.url)).toContain('https://www.youtube.com/watch?v=dos');
    release();
    await drainLinkSorting();
    const sorted = await listLinks(directId, me);
    expect(sorted.ok && sorted.items.map((one) => one.link.status)).toEqual(['ready', 'ready', 'ready', 'ready']);
  });

  it('keeps every link «Sin categoría» when no space of theirs has Lila installed', async () => {
    configureLinkSorting({ classifier: buildLinkClassifier() });
    await setLinkSorting({ chatId: directId, userId: me, enabled: true });
    await drainLinkSorting();
    const listed = await listLinks(directId, me);
    expect(listed.ok && listed.items).toHaveLength(4);
    expect(listed.ok && listed.items.every((one) => one.link.status === 'ready' && one.link.categoryId === null)).toBe(true);
    expect((await ChatModel.findById(directId).lean())!.linkSorting!.categories).toEqual([]);
  });

  it('keeps a link a person moved while Lila was still reading', async () => {
    const recetas = new Types.ObjectId();
    await ChatModel.updateOne({ _id: directId }, { $set: { linkSorting: { enabled: false, categories: [{ _id: recetas, name: 'Recetas', by: 'user' }] } } });
    let release: () => void = () => undefined;
    const network = new Promise<void>((resolve) => (release = resolve));
    configureLinkSorting({ readCard: async (url) => (await network, readCard(url)) });
    await setLinkSorting({ chatId: directId, userId: me, enabled: true });
    await MessageModel.updateOne({ chatId: directId, seq: 2 }, { $set: { 'link.categoryId': String(recetas), 'link.categoryBy': 'user' } });
    classifyAnswer = { ok: true, categoryId: null };
    release();
    await drainLinkSorting();
    expect((await MessageModel.findOne({ chatId: directId, seq: 2 }).lean())?.link).toMatchObject({ status: 'ready', categoryId: String(recetas), categoryBy: 'user' });
  });

  it('a backfill cut by a restart resumes when the view is opened', async () => {
    await ChatModel.updateOne({ _id: directId }, { $set: { linkSorting: { enabled: true, categories: [] } } });
    const listed = await listLinks(directId, me);
    expect(listed.ok && listed.items).toHaveLength(4);
    await drainLinkSorting();
    const sorted = await listLinks(directId, me);
    expect(sorted.ok && sorted.items.every((one) => one.link.status === 'ready')).toBe(true);
  });

  it('a new message whose card is still pending is read, not skipped', async () => {
    await setLinkSorting({ chatId: directId, userId: me, enabled: true });
    await drainLinkSorting();
    await MessageModel.updateOne({ chatId: directId, seq: 1 }, { $set: { 'link.status': 'pending' } });
    await sortLinkMessage(directId, 1);
    expect((await MessageModel.findOne({ chatId: directId, seq: 1 }).lean())?.link?.status).toBe('ready');
  });
});

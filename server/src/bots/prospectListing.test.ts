import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { DeviceModel, UserModel } from '../models.js';
import { ChatModel, MessageModel, ReceiptModel } from '../chatModels.js';
import { ReminderModel } from '../eventModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { setPushSender } from '../pushService.js';
import type { PushMessage } from '../pushSender.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotDeliveryModel, BotInstallationModel } from './botModels.js';
import { ProspectChannelModel } from './botProspects.js';
import { forgetBots } from './botRegistry.js';
import { sha256 } from './botSecrets.js';

/** «No es cliente» (José 16/12, via agentes): who writes from the ads to sell something leaves the inbox without opening the chat. */
let mongo: MongoMemoryServer;
let hook: Server;
let hookUrl = '';
let received: { type?: string; data?: Record<string, unknown> }[] = [];
const sent: PushMessage[] = [];
const app = buildApp({});
const TOKEN = 'lcb_test_listing_0123456789';
const PROSPECT = 'dali:test:seller-1';
let jose: Types.ObjectId;
let ana: Types.ObjectId;
let hidden: Types.ObjectId;
let outsider: Types.ObjectId;
let spaceId: Types.ObjectId;

const asUser = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' })}` });
const asBot = { Authorization: `Bearer ${TOKEN}` };
const base = { phone: '51987100099', last_activity_at: '2026-12-16T14:02:00.000Z', name: 'Publicidad Lima SAC' };
const put = (body: Record<string, unknown>) => request(app).put(`/api/bots/prospects/${encodeURIComponent(PROSPECT)}`).set(asBot).send(body);
const post = (body: Record<string, unknown>) => request(app).post('/api/bots/messages').set(asBot).send({ prospect: PROSPECT, ...body }).expect((res) => expect(res.status).toBeLessThan(300));
const list = (userId: Types.ObjectId, body: Record<string, unknown>) => request(app).post(`/api/workspaces/${spaceId}/prospects/${encodeURIComponent(PROSPECT)}/listing`).set(asUser(userId)).send(body);
const stored = async () => (await ProspectChannelModel.findOne({ prospectId: PROSPECT }).lean())!;
const chatFor = async (userId: Types.ObjectId) => {
  const { chatId } = await stored();
  const { body } = await request(app).get(`/api/chats?workspace=${spaceId}`).set(asUser(userId)).expect(200);
  return (body.chats as { id: string; unread: number }[]).find((one) => one.id === String(chatId))!;
};
const spaceUnread = async (userId: Types.ObjectId) => ((await request(app).get('/api/workspaces').set(asUser(userId)).expect(200)).body.workspaces as { id: string; unreadChats: number }[]).find((one) => one.id === String(spaceId))!.unreadChats;
const events = (type: string) => received.filter((event) => event.type === type).map((event) => event.data!);

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_prospect_listing'));
  hook = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      received.push(JSON.parse(raw || '{}'));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
    });
  });
  await new Promise<void>((resolve) => hook.listen(0, '127.0.0.1', resolve));
  const address = hook.address();
  hookUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/hook`;
});

afterAll(async () => {
  hook.close();
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  received = [];
  sent.length = 0;
  forgetBots();
  setPushSender({ send: async (message) => void sent.push(message), sendDatos: async () => undefined });
  await Promise.all([UserModel, DeviceModel, ChatModel, MessageModel, ReceiptModel, ReminderModel, WorkspaceMemberModel, WorkspaceModel, BotAppModel, BotDeliveryModel, BotInstallationModel, ProspectChannelModel].map((one) => (one as typeof UserModel).deleteMany({})));
  const users = await UserModel.create([{ phone: '51902049935', name: 'José Zamora' }, { phone: '51900000801', name: 'Ana Ríos' }, { phone: '51900000802', name: 'Oculto' }, { phone: '51900000803', name: 'Fuera' }, { phone: 'bot-dali', name: 'Dali' }]);
  const ids = users.map((user) => user._id) as [Types.ObjectId, Types.ObjectId, Types.ObjectId, Types.ObjectId, Types.ObjectId];
  [jose, ana, hidden, outsider] = ids;
  await DeviceModel.create({ deviceId: 'da', userId: ana, platform: 'android', pushToken: 'tok-ana' });
  spaceId = (await WorkspaceModel.create({ name: 'Dali · Test', ownerId: jose, joinCode: 'DALI-LIST' }))._id;
  await WorkspaceMemberModel.create([
    { workspaceId: spaceId, userId: jose, phone: '51902049935', role: 'owner', status: 'active' },
    { workspaceId: spaceId, userId: ana, phone: '51900000801', role: 'member', status: 'active' },
    { workspaceId: spaceId, userId: hidden, phone: '51900000802', role: 'member', status: 'active', hidden: true },
  ]);
  const appDoc = await BotAppModel.create({ clientId: 'lca_listing', clientSecretHash: 'x', name: 'Dali', redirectUris: ['https://agentes.example.com/cb'], webhookUrl: hookUrl });
  await BotInstallationModel.create({ appId: appDoc._id, workspaceId: spaceId, botUserId: ids[4], tokenHash: sha256(TOKEN), signingSecret: 'secret', installedBy: jose, grantedScopes: ['prospects:write', 'channels:history', 'chat:write'] });
  await put({ ...base, stage: 'lost', listing: 'prospect' }).expect(201);
  await post({ as_contact: true, text: 'Le ofrezco publicidad', idempotency_key: 'wa-1' });
  await post({ as_contact: true, text: '¿Con quién hablo?', idempotency_key: 'wa-2' });
});

describe('POST …/prospects/:id/listing', () => {
  it('takes the person out of sales, grows the version and tells agentes', async () => {
    const { body } = await list(ana, { version: 0, listing: 'chat' }).expect(200);
    expect(body.prospect).toMatchObject({ id: PROSPECT, listing: 'chat', version: 1, quietSeq: 2 });
    await vi.waitFor(() => expect(events('prospect.listing.requested')).toHaveLength(1));
    expect(events('prospect.listing.requested')[0]).toMatchObject({ prospect_id: PROSPECT, listing: 'chat', version: 1, user: { id: String(ana), name: 'Ana Ríos' }, at: expect.any(String) });
  });

  it('«Deshacer» brings it back with the same counter and what was unread', async () => {
    await list(ana, { version: 0, listing: 'chat' }).expect(200);
    const { body } = await list(ana, { version: 1, listing: 'prospect' }).expect(200);
    expect(body.prospect).toMatchObject({ listing: 'prospect', version: 2 });
    expect(body.prospect.quietSeq).toBeUndefined();
    await vi.waitFor(() => expect(events('prospect.listing.requested').map((one) => [one.listing, one.version])).toEqual([['chat', 1], ['prospect', 2]]));
    expect((await chatFor(ana)).unread).toBe(2);
  });

  it('the same people who change a prospect, and nobody else', async () => {
    await list(outsider, { version: 0, listing: 'chat' }).expect(404);
    expect((await list(hidden, { version: 0, listing: 'chat' }).expect(403)).body.error).toBe('incognito');
    await list(ana, { version: 0, listing: 'spam' }).expect(400);
    await request(app).post(`/api/workspaces/${spaceId}/prospects/${encodeURIComponent(PROSPECT)}/listing`).send({ version: 0, listing: 'chat' }).expect(401);
    await list(ana, { version: 0, listing: 'chat' }).expect(200);
    expect((await list(jose, { version: 0, listing: 'chat' }).expect(409)).body).toMatchObject({ error: 'stale', prospect: { listing: 'chat', version: 1 } });
    expect(events('prospect.listing.requested').length).toBeLessThanOrEqual(1);
  });
});

describe('what a dismissed person had pending', () => {
  it('does not count as unread for anybody, in the chat or in the space; what they write afterwards does', async () => {
    expect((await chatFor(ana)).unread).toBe(2);
    await list(jose, { version: 0, listing: 'chat' }).expect(200);
    expect((await chatFor(ana)).unread).toBe(0);
    expect(await spaceUnread(ana)).toBe(0);
    await post({ as_contact: true, text: 'Les escribo de nuevo', idempotency_key: 'wa-3' });
    expect((await chatFor(ana)).unread).toBe(1);
    expect(await spaceUnread(ana)).toBe(1);
  });

  it('Dali answering them neither rings nor counts; the person writing again rings', async () => {
    await vi.waitFor(() => expect(sent.length).toBeGreaterThanOrEqual(2));
    await list(jose, { version: 0, listing: 'chat' }).expect(200);
    sent.length = 0;
    await post({ text: 'Gracias, por ahora no necesitamos.', idempotency_key: 'dali-1' });
    // The unread count is already 0 before this post: wait for what the post writes (it raced, 26/12).
    await vi.waitFor(async () => expect((await stored()).quietSeq).toBe(3));
    expect((await chatFor(ana)).unread).toBe(0);
    await post({ as_contact: true, text: '¿Y el próximo mes?', idempotency_key: 'wa-3' });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ body: expect.stringContaining('¿Y el próximo mes?') });
    expect((await chatFor(ana)).unread).toBe(1);
    // They wrote: from here it is a chat like any other.
    await post({ text: 'Le avisamos.', idempotency_key: 'dali-2' });
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect((await chatFor(ana)).unread).toBe(2);
  });

  it('its reminder goes quiet, and the undo wakes it up', async () => {
    const at = new Date(Date.now() + 3 * 60 * 60_000).toISOString();
    await request(app).patch(`/api/workspaces/${spaceId}/prospects/${encodeURIComponent(PROSPECT)}`).set(asUser(ana)).send({ version: 0, next_action: { kind: 'call', at } }).expect(200);
    const reminder = async () => (await ReminderModel.findOne({}).lean())!.active;
    expect(await reminder()).toBe(true);
    await list(ana, { version: 1, listing: 'chat' }).expect(200);
    expect(await reminder()).toBe(false);
    await list(ana, { version: 2, listing: 'prospect' }).expect(200);
    expect(await reminder()).toBe(true);
  });
});

describe('agentes\' PUT after the decision', () => {
  it('an old one does not bring the row back; the one that confirms it opens the door again', async () => {
    await list(ana, { version: 0, listing: 'chat' }).expect(200);
    await put({ ...base, stage: 'lost', listing: 'prospect' }).expect(200);
    expect((await stored()).listing).toBe('chat');
    await put({ ...base, stage: 'lost' }).expect(200);
    expect((await stored()).listing).toBe('chat');
    await put({ ...base, listing: 'chat' }).expect(200);
    await put({ ...base, stage: 'to_quote', listing: 'prospect' }).expect(200);
    expect((await stored()).listing).toBe('prospect');
  });

  it('after «Deshacer», a PUT without listing confirms it: agentes does not send it for a sale', async () => {
    await list(ana, { version: 0, listing: 'chat' }).expect(200);
    await list(ana, { version: 1, listing: 'prospect' }).expect(200);
    await put({ ...base, listing: 'chat' }).expect(200);
    expect((await stored()).listing).toBe('prospect');
    await put(base).expect(200);
    await put({ ...base, listing: 'chat' }).expect(200);
    expect((await stored()).listing).toBe('chat');
  });
});

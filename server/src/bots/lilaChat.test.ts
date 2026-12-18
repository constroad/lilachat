import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { configureDevelopers } from './botApps.js';
import { BotAppModel, BotCommandRunModel, BotInstallationModel } from './botModels.js';

/** José 17/12, «sí, usa la Lila de Agentes»: each person's own chat with agentes' Lila of the open space. */
let mongo: MongoMemoryServer;
let hook: Server;
let hookUrl = '';
let heard: { type?: string; data?: Record<string, unknown> }[] = [];
let ana: Types.ObjectId;
let spaceId: Types.ObjectId;
let bareSpace: Types.ObjectId;
let lilaId: Types.ObjectId;
const app = buildApp();
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: 'd', email: 'x' })}` });

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_lila_chat_test'));
  hook = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      heard.push(JSON.parse(raw) as (typeof heard)[number]);
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ response_type: 'ephemeral', text: 'Hoy salieron 84 m³.' }));
    });
  });
  await new Promise<void>((resolve) => hook.listen(0, '127.0.0.1', resolve));
  hookUrl = `http://127.0.0.1:${(hook.address() as AddressInfo).port}/v1/channels/lilachat/events`;
});
afterAll(async () => {
  configureDevelopers(['lca_lnkjg6KXzr_GBiF-YG3V']);
  await new Promise<void>((resolve) => hook.close(() => resolve()));
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  heard = [];
  await Promise.all([UserModel, ChatModel, MessageModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, BotCommandRunModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  configureDevelopers(['lca_test_lila']);
  ana = (await UserModel.create({ phone: '51922222222', name: 'Ana' }))._id as Types.ObjectId;
  const spaces = await WorkspaceModel.create([{ name: 'Test', ownerId: ana, joinCode: 'TEST-1111', lilaChat: true }, { name: 'Sin Lila', ownerId: ana, joinCode: 'TEST-2222', lilaChat: true }]);
  [spaceId, bareSpace] = [spaces[0]!._id as Types.ObjectId, spaces[1]!._id as Types.ObjectId];
  for (const workspaceId of [spaceId, bareSpace]) await WorkspaceMemberModel.create({ workspaceId, userId: ana, phone: '51922222222', role: 'owner', status: 'active' });
  const bot = (await UserModel.create({ phone: 'bot-lila', name: 'Lila' }))._id as Types.ObjectId;
  const lila = await BotAppModel.create({ clientId: 'lca_test_lila', clientSecretHash: 'x', name: 'Lila', redirectUris: ['https://agentes.test/cb'], webhookUrl: hookUrl, commands: [{ command: 'lila', description: 'Pregúntale a Lila' }] });
  lilaId = lila._id;
  await BotInstallationModel.create({ appId: lila._id, workspaceId: spaceId, botUserId: bot, tokenHash: 't', signingSecret: 's', installedBy: ana });
});

describe('the own chat with Lila', () => {
  it('is the 1:1 with agentes\' Lila of that space, the same one each time; a space without her has none', async () => {
    const first = (await request(app).get(`/api/workspaces/${spaceId}/lila-chat`).set(auth(ana)).expect(200)).body;
    const again = (await request(app).get(`/api/workspaces/${spaceId}/lila-chat`).set(auth(ana)).expect(200)).body;
    expect([first.chatId, first.appId]).toEqual([again.chatId, String(lilaId)]);
    await request(app).get(`/api/workspaces/${bareSpace}/lila-chat`).set(auth(ana)).expect(404);
    await request(app).get(`/api/workspaces/${spaceId}/lila-chat`).set(auth(new Types.ObjectId())).expect(404);
  });

  it('what is written there goes as /lila, one call, and her answer stays as her message, ready to be read aloud', async () => {
    const { chatId } = (await request(app).get(`/api/workspaces/${spaceId}/lila-chat`).set(auth(ana))).body as { chatId: string };
    const asked = await request(app).post(`/api/chats/${chatId}/commands`).set(auth(ana)).send({ app_id: String(lilaId), command: 'lila', text: '¿cuántos cubos?', spoken: true }).expect(200);
    expect(asked.body).toMatchObject({ outcome: 'posted', response: { text: 'Hoy salieron 84 m³.' } });
    // One call: the asker's line is stored by the server, and the app never hears it as a message.
    expect(heard.map((event) => event.type)).toEqual(['command.invoked']);
    const kept = await MessageModel.find({ chatId }).sort({ seq: 1 }).lean();
    expect(kept.map((message) => [String(message.senderId) === String(ana), message.body])).toEqual([[true, '¿cuántos cubos?'], [false, 'Hoy salieron 84 m³.']]);
    expect((await BotCommandRunModel.findById(asked.body.commandId).lean())?.answer).toEqual({ text: 'Hoy salieron 84 m³.' });
  });

  it('a space with only an app agentes created that answers /lila (Inframaq, 18/12) gets its chat; one without /lila does not', async () => {
    const otherBot = (await UserModel.create({ phone: 'bot-inframaq', name: 'Inframaq' }))._id as Types.ObjectId;
    const quietBot = (await UserModel.create({ phone: 'bot-quiet', name: 'Quiet' }))._id as Types.ObjectId;
    const [inframaq, quiet] = await BotAppModel.create([
      { clientId: 'lca_inframaq', clientSecretHash: 'x', name: 'Inframaq', redirectUris: [], webhookUrl: hookUrl, ownerAppId: lilaId, key: 'inframaq', commands: [{ command: 'lila', description: 'Pregúntale a Lila' }] },
      { clientId: 'lca_quiet', clientSecretHash: 'x', name: 'Quiet', redirectUris: [], webhookUrl: hookUrl, ownerAppId: lilaId, key: 'quiet', commands: [{ command: 'clima', description: 'Clima' }] },
    ]);
    await BotInstallationModel.create([
      { appId: quiet!._id, workspaceId: bareSpace, botUserId: quietBot, tokenHash: 'q', signingSecret: 's', installedBy: ana },
      { appId: inframaq!._id, workspaceId: bareSpace, botUserId: otherBot, tokenHash: 'i', signingSecret: 's', installedBy: ana },
    ]);
    const chat = (await request(app).get(`/api/workspaces/${bareSpace}/lila-chat`).set(auth(ana)).expect(200)).body;
    expect([chat.appId, chat.botUserId]).toEqual([String(inframaq!._id), String(otherBot)]);
    // The developer app itself still wins where both are installed.
    await BotInstallationModel.create({ appId: inframaq!._id, workspaceId: spaceId, botUserId: otherBot, tokenHash: 'i2', signingSecret: 's', installedBy: ana });
    expect((await request(app).get(`/api/workspaces/${spaceId}/lila-chat`).set(auth(ana)).expect(200)).body.appId).toBe(String(lilaId));
  });

  it('costs, so it is off until an admin turns it on (José 18/12): no own chat and no voice; typed /lila still works', async () => {
    await request(app).patch(`/api/workspaces/${spaceId}`).set(auth(ana)).send({ lilaChat: false }).expect(200);
    await request(app).get(`/api/workspaces/${spaceId}/lila-chat`).set(auth(ana)).expect(404);
    const general = await ChatModel.create({ kind: 'group', name: 'general', workspaceId: spaceId, channel: { visibility: 'public' }, members: [{ userId: ana, role: 'admin' }], lastSeq: 0 });
    const spoken = await request(app).post(`/api/chats/${general._id}/commands`).set(auth(ana)).send({ app_id: String(lilaId), command: 'lila', text: 'hola', spoken: true }).expect(403);
    expect(spoken.body.error).toBe('assistant_off');
    expect(heard).toEqual([]);
    await request(app).post(`/api/chats/${general._id}/commands`).set(auth(ana)).send({ app_id: String(lilaId), command: 'lila', text: 'hola' }).expect(200);
    const turned = await request(app).patch(`/api/workspaces/${spaceId}`).set(auth(ana)).send({ lilaChat: true }).expect(200);
    expect(turned.body.workspace.lilaChat).toBe(true);
    await request(app).get(`/api/workspaces/${spaceId}/lila-chat`).set(auth(ana)).expect(200);
  });

  it('/obrix is the command (José 18/12): an app that only declares /lila hears it as /lila, and her answer stays', async () => {
    const { chatId } = (await request(app).get(`/api/workspaces/${spaceId}/lila-chat`).set(auth(ana))).body as { chatId: string };
    const asked = await request(app).post(`/api/chats/${chatId}/commands`).set(auth(ana)).send({ app_id: String(lilaId), command: 'obrix', text: '¿cuántos cubos?' }).expect(200);
    expect(asked.body.outcome).toBe('posted');
    expect(heard.map((event) => [event.type, event.data?.command])).toEqual([['command.invoked', 'lila']]);
    expect(await MessageModel.countDocuments({ chatId })).toBe(2);
  });
});

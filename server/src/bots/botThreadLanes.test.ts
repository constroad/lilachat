import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import type { Server as SocketServer } from 'socket.io';
import request from 'supertest';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { ChecklistModel } from '../checklistModel.js';
import { fijarServidorDelReparto } from '../reparto.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';
import { forgetBots } from './botRegistry.js';
import { installApp } from './botInstall.js';
import { sha256 } from './botSecrets.js';

/** José 23/12: the client's order card carries a plant thread and a site thread, two lanes of its one thread. */
const TOKEN = 'lcb_lanes';
const app = buildApp({});
const frames: { room: string; event: string }[] = [];
const fakeIo = { to: (room: string) => ({ emit: (event: string) => frames.push({ room, event }) }) };
let mongo: MongoMemoryServer;
let jose: Types.ObjectId;
let channel: Types.ObjectId;

const post = (body: Record<string, unknown>) => request(app).post('/api/bots/messages').set({ Authorization: `Bearer ${TOKEN}` }).send({ channel_id: String(channel), ...body });

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_bot_lanes'));
  fijarServidorDelReparto(fakeIo as unknown as SocketServer);
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  forgetBots();
  await Promise.all([UserModel, ChatModel, MessageModel, ChecklistModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  jose = (await UserModel.create({ phone: '902049935', name: 'José' }))._id;
  const spaceId = (await WorkspaceModel.create({ name: 'Test', ownerId: jose, joinCode: 'TEST-8355' }))._id;
  await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: jose, phone: '902049935', role: 'owner', status: 'active' });
  channel = (await ChatModel.create({ kind: 'group', name: 'planta', workspaceId: spaceId, channel: { visibility: 'public' }, members: [{ userId: jose, role: 'admin' }], lastSeq: 0 }))._id;
  const bot = await BotAppModel.create({ clientId: 'lca_portal', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://agentes.example.com/vuelta'], webhookUrl: 'http://127.0.0.1:1/events', scopes: [] });
  const { installation } = await installApp({ app: bot.toObject(), workspaceId: spaceId, installedBy: jose });
  await BotInstallationModel.updateOne({ _id: installation._id }, { $set: { tokenHash: sha256(TOKEN) } });
  frames.length = 0;
});

describe('thread_lane in POST /api/bots/messages', () => {
  const card = { kicker: 'PEDIDO', title: '260 m³', blocks: [{ type: 'rows', rows: [{ label: 'Hilo de planta', value: 'Unidad 1', lane: 'planta' }, { label: 'Hilo de obra', value: 'Unidad 1', lane: 'obra' }] }] };

  it("keeps each reply's lane, and the card keeps the rows that open them", async () => {
    const { message: root } = (await post({ card, idempotency_key: 'k1' }).expect(201)).body;
    await post({ text: 'Unidad 1 · planta', thread_of: root.seq, thread_lane: 'planta', idempotency_key: 'k2' }).expect(201);
    await post({ text: 'Unidad 1 · obra', thread_of: root.seq, thread_lane: 'obra', idempotency_key: 'k3' }).expect(201);
    await post({ text: 'Sin carril', thread_of: root.seq, idempotency_key: 'k4' }).expect(201);
    const replies = await MessageModel.find({ chatId: channel, hiloDe: root.seq }).sort({ seq: 1 }).lean();
    expect(replies.map((one) => one.hiloCarril)).toEqual(['planta', 'obra', undefined]);
    expect((await MessageModel.findById(root.id).lean())!.hilo).toMatchObject({ respuestas: 3 });
    const kept = (await MessageModel.findById(root.id).lean())!.card as { blocks: Array<{ rows: Array<{ lane?: string }> }> };
    expect(kept.blocks[0]!.rows.map((row) => row.lane)).toEqual(['planta', 'obra']);
  });

  it('a lane without a thread, or a bad one, answers 400 and publishes nothing', async () => {
    await post({ text: 'x', thread_lane: 'planta', idempotency_key: 'k1' }).expect(400);
    await post({ text: 'x', thread_of: 1, thread_lane: 'Planta Uno', idempotency_key: 'k2' }).expect(400);
    expect(await MessageModel.countDocuments({})).toBe(0);
  });
});

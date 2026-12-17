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

/** José 17/12: an app keeps its own message pinned for some hours, without being an admin of the channel. */
const HOUR_MS = 3_600_000;
const TOKEN = 'lcb_pins';
const app = buildApp({});
const frames: { room: string; event: string }[] = [];
const fakeIo = { to: (room: string) => ({ emit: (event: string) => frames.push({ room, event }) }) };
let mongo: MongoMemoryServer;
let jose: Types.ObjectId;
let botId: Types.ObjectId;
let channel: Types.ObjectId;

const post = (body: Record<string, unknown>) => request(app).post('/api/bots/messages').set({ Authorization: `Bearer ${TOKEN}` }).send({ channel_id: String(channel), ...body });
const patch = (id: string, body: Record<string, unknown>) => request(app).patch(`/api/bots/messages/${id}`).set({ Authorization: `Bearer ${TOKEN}` }).send(body);
const pins = async () => (await ChatModel.findById(channel).lean())!.fijados ?? [];
const told = (event: string) => frames.filter((one) => one.event === event && one.room.includes(String(jose))).length;
const CHECKLIST = { title: 'Turno', items: [{ text: 'Abrir' }, { text: 'Cerrar' }] };

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_bot_pins'));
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
  botId = installation.botUserId;
  frames.length = 0;
});

describe('pin in POST /api/bots/messages', () => {
  it('pins its message as the bot, for those hours, without being an admin and without a line in the chat', async () => {
    const { message } = (await post({ text: 'Turno de hoy', pin: { hours: 8 }, idempotency_key: 'k1' }).expect(201)).body;

    const [pin] = await pins();
    expect(pin).toMatchObject({ seq: message.seq, por: botId });
    expect(pin!.hasta.getTime() - pin!.en.getTime()).toBe(8 * HOUR_MS);
    expect(told('chat.changed')).toBe(1);
    expect(await MessageModel.countDocuments({ chatId: channel, kind: 'system' })).toBe(0);
  });

  it('a retry with the same key neither pins twice nor renews the hours', async () => {
    const body = { text: 'Turno de hoy', pin: { hours: 8 }, idempotency_key: 'k1' };
    await post(body).expect(201);
    const before = await pins();
    await post(body).expect(200);
    expect(await pins()).toEqual(before);
    expect(told('chat.changed')).toBe(1);
  });

  it('with a checklist it pins its card, which the bot can also edit and answer in a thread', async () => {
    const { message } = (await post({ checklist: CHECKLIST, pin: { hours: 12 }, idempotency_key: 'k1' }).expect(201)).body;
    expect((await pins()).map((pin) => pin.seq)).toEqual([message.seq]);
    expect(await MessageModel.findById(message.id).lean()).toMatchObject({ kind: 'checklist', senderId: botId });

    await patch(message.id, { pin: null }).expect(200);
    expect(await pins()).toEqual([]);
    await patch(message.id, { pin: { hours: 1.5 } }).expect(200);
    expect(await pins()).toHaveLength(1);
    await post({ text: 'Falta cerrar', thread_of: message.seq, idempotency_key: 'k2' }).expect(201);
    expect((await MessageModel.findById(message.id).lean())!.hilo).toMatchObject({ respuestas: 1 });
  });

  it('out of range or in a 1:1 it answers 400 and publishes nothing', async () => {
    const refused = (await post({ text: 'x', pin: { hours: 73 }, idempotency_key: 'k1' }).expect(400)).body;
    expect(refused.error).toBe('invalid_request');
    await post({ channel_id: undefined, user: { id: String(jose) }, text: 'x', pin: { hours: 4 }, idempotency_key: 'k2' }).expect(400);
    expect(await MessageModel.countDocuments({})).toBe(0);
  });
});

describe('pin in PATCH /api/bots/messages/:id', () => {
  const publish = async (body: Record<string, unknown> = {}) => (await post({ text: 'Turno de hoy', idempotency_key: 'k1', ...body }).expect(201)).body.message as { id: string; seq: number };

  it('only `pin` leaves the message as it was: no edit, and nobody is told of one', async () => {
    const message = await publish();
    const before = await MessageModel.findById(message.id).lean();
    await patch(message.id, { pin: { hours: 24 } }).expect(200);
    expect(await MessageModel.findById(message.id).lean()).toEqual(before);
    expect(told('msg.edited')).toBe(0);
    expect(told('chat.changed')).toBe(1);
    expect((await pins()).map((pin) => pin.seq)).toEqual([message.seq]);
  });

  it('a text with `pin` does both, and a wrong `pin` does neither', async () => {
    const message = await publish();
    await patch(message.id, { text: 'Otro', pin: { hours: 0 } }).expect(400);
    expect((await MessageModel.findById(message.id).lean())!.body).toBe('Turno de hoy');
    await patch(message.id, { text: 'Turno de mañana', pin: { hours: 24 } }).expect(200);
    expect((await MessageModel.findById(message.id).lean())!.body).toBe('Turno de mañana');
    expect(await pins()).toHaveLength(1);
  });

  it('editing the text of a pinned message refreshes the bar; an unpinned one does not reload the lists', async () => {
    const message = await publish({ pin: { hours: 8 } });
    const loose = await publish({ idempotency_key: 'k2' });
    frames.length = 0;
    await patch(loose.id, { text: 'Otro' }).expect(200);
    expect(told('chat.changed')).toBe(0);
    await patch(message.id, { text: 'Turno de mañana' }).expect(200);
    expect(told('chat.changed')).toBe(1);
  });

  it('in a 1:1 it answers 400 and the text stays', async () => {
    const message = await publish({ channel_id: undefined, user: { id: String(jose) } });
    await patch(message.id, { text: 'Otro', pin: { hours: 8 } }).expect(400);
    expect((await MessageModel.findById(message.id).lean())!.body).toBe('Turno de hoy');
  });

  it('an empty edit is still refused', async () => {
    await patch((await publish()).id, {}).expect(400);
  });
});

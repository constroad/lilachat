import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import type { Server as SocketServer } from 'socket.io';
import request from 'supertest';
import { BOT_MARKS_EVENT, BOT_MARK_LIMITS } from '@lilachat/shared';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { fijarServidorDelReparto } from '../reparto.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';
import { forgetBots } from './botRegistry.js';
import { installApp } from './botInstall.js';
import { sha256 } from './botSecrets.js';

/** José 25/12: Lila marks each voucher of #flujo-caja «Registrado en Portal», «Sin registrar» or «Borrado en Portal». */
const TOKEN = 'lcb_marks';
const OTHER_TOKEN = 'lcb_marks_other';
const app = buildApp({});
const frames: { room: string; event: string; frame: Record<string, unknown> }[] = [];
const fakeIo = { to: (room: string) => ({ emit: (event: string, frame: Record<string, unknown>) => frames.push({ room, event, frame }) }) };
let mongo: MongoMemoryServer;
let aracely: Types.ObjectId;
let botId: Types.ObjectId;
let otherBotId: Types.ObjectId;
let channel: Types.ObjectId;

const OK = { key: 'portal-record', status: 'ok', label: 'Registrado en Portal · S/ 120.00', url: 'https://portal.constroad.com/admin/caja/77' };
const put = (seq: number | string, body: unknown, token = TOKEN, chatId = String(channel)) => request(app).put(`/api/bots/messages/${chatId}/${seq}/mark`).set({ Authorization: `Bearer ${token}` }).send(body as object);
const clear = (seq: number, key: string, token = TOKEN) => request(app).delete(`/api/bots/messages/${channel}/${seq}/mark`).query({ key }).set({ Authorization: `Bearer ${token}` });
const told = () => frames.filter((one) => one.event === BOT_MARKS_EVENT);
const marksOf = async (seq: number) => (await MessageModel.findOne({ chatId: channel, seq }).lean())!.botMarks;

async function installBot(spaceId: Types.ObjectId, clientId: string, token: string): Promise<Types.ObjectId> {
  const bot = await BotAppModel.create({ clientId, clientSecretHash: 'x', name: clientId, redirectUris: ['https://agentes.example.com/vuelta'], webhookUrl: 'http://127.0.0.1:1/events', scopes: [] });
  const { installation } = await installApp({ app: bot.toObject(), workspaceId: spaceId, installedBy: aracely });
  await BotInstallationModel.updateOne({ _id: installation._id }, { $set: { tokenHash: sha256(token) } });
  return installation.botUserId;
}

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_bot_marks'));
  fijarServidorDelReparto(fakeIo as unknown as SocketServer);
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  forgetBots();
  await Promise.all([UserModel, ChatModel, MessageModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  aracely = (await UserModel.create({ phone: '900000001', name: 'Aracely' }))._id;
  const spaceId = (await WorkspaceModel.create({ name: 'Test', ownerId: aracely, joinCode: 'TEST-2512' }))._id;
  await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: aracely, phone: '900000001', role: 'owner', status: 'active' });
  botId = await installBot(spaceId, 'lca_lila', TOKEN);
  otherBotId = await installBot(spaceId, 'lca_other', OTHER_TOKEN);
  channel = (await ChatModel.create({ kind: 'group', name: 'flujo-caja', workspaceId: spaceId, channel: { visibility: 'public' }, members: [{ userId: aracely, role: 'admin' }, { userId: botId, role: 'member' }], lastSeq: 2 }))._id;
  await MessageModel.create({ chatId: channel, seq: 1, senderId: aracely, clientKey: 'v1', kind: 'image', media: { mediaId: 'voucher', url: '/files/voucher.jpg', mime: 'image/jpeg' } });
  await MessageModel.create({ chatId: channel, seq: 2, senderId: aracely, clientKey: 'v2', kind: 'text', body: 'Yape 50' });
  frames.length = 0;
});

describe('PUT /api/bots/messages/:chatId/:seq/mark', () => {
  it('marks a person photo, keeps it under the bot and its key, and tells every member', async () => {
    const reply = await put(1, OK).expect(200);

    expect(reply.body).toMatchObject({ message: { channel_id: String(channel), seq: 1 }, mark: { key: 'portal-record', status: 'ok', label: OK.label, url: OK.url }, changed: true });
    const slot = `${botId}:portal-record`;
    expect((await marksOf(1))![slot]).toMatchObject({ botId: String(botId), key: 'portal-record', status: 'ok' });
    expect(told().map((one) => one.room).sort()).toEqual([`user:${aracely}`, `user:${botId}`].sort());
    expect(told()[0]!.frame).toMatchObject({ chatId: String(channel), seq: 1, botMarks: { [slot]: { status: 'ok' } } });
  });

  it('is idempotent: the same mark again writes nothing and tells nobody', async () => {
    await put(1, OK).expect(200);
    const before = await marksOf(1);
    frames.length = 0;

    const again = await put(1, OK).expect(200);

    expect(again.body.changed).toBe(false);
    expect(await marksOf(1)).toEqual(before);
    expect(told()).toHaveLength(0);
  });

  it('moves the same slot from ok to pending to removed', async () => {
    await put(1, OK).expect(200);
    await put(1, { key: 'portal-record', status: 'pending', label: 'Sin registrar' }).expect(200);
    await put(1, { key: 'portal-record', status: 'removed', label: 'Borrado en Portal' }).expect(200);

    const marks = await marksOf(1);
    expect(Object.keys(marks!)).toEqual([`${botId}:portal-record`]);
    expect(marks![`${botId}:portal-record`]).toMatchObject({ status: 'removed', label: 'Borrado en Portal' });
    expect(marks![`${botId}:portal-record`]!.url).toBeUndefined();
    expect(told().filter((one) => one.room === `user:${aracely}`)).toHaveLength(3);
  });

  it('marks a text too', async () => {
    await put(2, { key: 'portal-record', status: 'pending', label: 'Sin registrar' }).expect(200);
    expect(Object.keys((await marksOf(2))!)).toHaveLength(1);
  });

  it('refuses a bot that is not in the chat', async () => {
    const reply = await put(1, OK, OTHER_TOKEN).expect(403);
    expect(reply.body.error).toBe('not_in_channel');
    expect(await marksOf(1)).toBeUndefined();
    expect(told()).toHaveLength(0);
  });

  it('two bots in the chat keep their own slots under the same key', async () => {
    await ChatModel.updateOne({ _id: channel }, { $push: { members: { userId: otherBotId, role: 'member' } } });
    await put(1, OK).expect(200);
    await put(1, { ...OK, status: 'error', label: 'Otro bot' }, OTHER_TOKEN).expect(200);
    const marks = await marksOf(1);
    expect(marks![`${botId}:portal-record`]!.status).toBe('ok');
    expect(marks![`${otherBotId}:portal-record`]!.status).toBe('error');
  });

  it.each([
    ['a chat that does not exist', () => put(1, OK, TOKEN, String(new Types.ObjectId())), 404, 'channel_not_found'],
    ['a chat id that is not an id', () => put(1, OK, TOKEN, 'nope'), 404, 'channel_not_found'],
    ['a message that does not exist', () => put(99, OK), 404, 'message_not_found'],
    ['a seq that is not a number', () => put('abc', OK), 400, 'invalid_request'],
    ['a foreign link', () => put(1, { ...OK, url: 'https://evil.com/x' }), 400, 'invalid_request'],
    ['a status it does not know', () => put(1, { ...OK, status: 'done' }), 400, 'invalid_request'],
  ])('refuses %s', async (_case, send, status, error) => {
    const reply = await send().expect(status);
    expect(reply.body.error).toBe(error);
  });

  it('refuses a deleted message', async () => {
    await MessageModel.updateOne({ chatId: channel, seq: 1 }, { $set: { deletedAt: new Date() } });
    expect((await put(1, OK).expect(404)).body.error).toBe('message_not_found');
  });

  it('refuses a token that is not valid', async () => {
    await put(1, OK, 'lcb_nope').expect(401);
  });

  it(`stops a message at ${BOT_MARK_LIMITS.perMessage} slots, but still updates one it has`, async () => {
    for (let index = 0; index < BOT_MARK_LIMITS.perMessage; index += 1) await put(1, { ...OK, key: `k${index}` }).expect(200);
    expect((await put(1, { ...OK, key: 'one-more' }).expect(409)).body.error).toBe('too_many_marks');
    await put(1, { ...OK, key: 'k0', status: 'removed' }).expect(200);
  });
});

describe('DELETE /api/bots/messages/:chatId/:seq/mark?key=', () => {
  it('clears its mark and tells the members that none is left', async () => {
    await put(1, OK).expect(200);
    frames.length = 0;

    await clear(1, 'portal-record').expect(204);

    expect(await marksOf(1)).toBeUndefined();
    expect(told()[0]!.frame).toMatchObject({ chatId: String(channel), seq: 1, botMarks: null });
  });

  it('is idempotent: clearing what is not there answers 204 and tells nobody', async () => {
    await clear(1, 'portal-record').expect(204);
    expect(told()).toHaveLength(0);
  });

  it('never clears another bot’s mark', async () => {
    await ChatModel.updateOne({ _id: channel }, { $push: { members: { userId: otherBotId, role: 'member' } } });
    await put(1, OK).expect(200);
    await clear(1, 'portal-record', OTHER_TOKEN).expect(204);
    expect(Object.keys((await marksOf(1))!)).toEqual([`${botId}:portal-record`]);
  });

  it('refuses a bot outside the chat and a bad key', async () => {
    expect((await clear(1, 'portal-record', OTHER_TOKEN).expect(403)).body.error).toBe('not_in_channel');
    expect((await clear(1, 'a.b').expect(400)).body.error).toBe('invalid_request');
  });
});

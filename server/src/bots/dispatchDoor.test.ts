import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { DISPATCH_SHORTCUT, itemKey } from '@lilachat/shared';
import { rawDispatch, rawQueue } from '../../../shared/src/plantDispatch.fixture.js';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { configureFormFiles, FormFileModel } from './botForms.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';

/** The plant's dispatches (José 16/12; contract: Portal `DISPATCH-OBRIX.spec.md` §3). */
let mongo: MongoMemoryServer;
let hook: Server;
let hookUrl = '';
let answer: { status: number; body: unknown };
let received: { type?: string; data?: Record<string, unknown> }[] = [];
let ana: Types.ObjectId;
let spaceId: Types.ObjectId;
let plant: Types.ObjectId;
const app = buildApp();
const REQUEST = '0b6f1a4e-2c3d-4e5f-8a9b-1c2d3e4f5a6b';
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' })}` });
const run = (body: Record<string, unknown>, who = ana) => request(app).post(`/api/workspaces/${spaceId}/dispatch/tools`).set(auth(who)).send({ request_id: REQUEST, ...body });
const queue = { tool: 'cola_de_despachos', args: { fecha: '2026-12-16' } };
const finish = { tool: 'terminar_despacho', args: { despachoId: 'd1' } };
const SETTING = `itemSettings.${itemKey('shortcut', DISPATCH_SHORTCUT)}`;

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_dispatch_door_test'));
  hook = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      received.push(JSON.parse(raw) as (typeof received)[number]);
      res.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer.body));
    });
  });
  await new Promise<void>((resolve) => hook.listen(0, '127.0.0.1', resolve));
  const address = hook.address();
  hookUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/v1/channels/lilachat/events`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => hook.close(() => resolve()));
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  received = [];
  answer = { status: 200, body: { data: rawQueue() } };
  await Promise.all([UserModel, ChatModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  ana = (await UserModel.create({ phone: '51922222222', name: 'Ana' }))._id as Types.ObjectId;
  spaceId = (await WorkspaceModel.create({ name: 'Test', ownerId: ana, joinCode: 'TEST-7K3P' }))._id;
  await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: ana, phone: '51922222222', role: 'owner', status: 'active' });
  const bot = (await UserModel.create({ phone: 'bot-portal', name: 'Portal' }))._id as Types.ObjectId;
  const portal = await BotAppModel.create({ clientId: 'lca_portal', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://agentes.example.com/cb'], webhookUrl: hookUrl, shortcuts: [{ key: DISPATCH_SHORTCUT, name: 'Despachar' }] });
  plant = (await ChatModel.create({ kind: 'group', name: 'planta', workspaceId: spaceId, channel: { visibility: 'public' }, members: [{ userId: ana, role: 'admin' }, { userId: bot, role: 'member' }] }))._id as Types.ObjectId;
  await BotInstallationModel.create({ appId: portal._id, workspaceId: spaceId, botUserId: bot, tokenHash: 'h1', signingSecret: 'secret', installedBy: ana, itemsV2: true, itemSettings: { [itemKey('shortcut', DISPATCH_SHORTCUT)]: { channels: [String(plant)], direct: false, global: true, who: { kind: 'everyone' } } } });
});

describe('a dispatch tool', () => {
  it('reaches agentes as the person, with the item it goes through, its place and the request\'s key', async () => {
    const answered = await run({ ...queue, chat_id: String(plant) }).expect(200);
    expect(received[0]).toMatchObject({ type: 'dispatch.requested', data: { tool: 'cola_de_despachos', args: { fecha: '2026-12-16' }, request_id: REQUEST, access: { shortcut: DISPATCH_SHORTCUT, user_id: String(ana), space_id: String(spaceId) }, place: 'channel', channel_id: String(plant), user: { id: String(ana), name: 'Ana' } } });
    const { expires_at: expiresAt } = (received[0]?.data?.access ?? {}) as { expires_at: string };
    expect(Date.parse(expiresAt) - Date.now()).toBeLessThanOrEqual(5 * 60_000);
    expect(Date.parse(expiresAt)).toBeGreaterThan(Date.now());
    expect(answered.body.data.despachos).toHaveLength(5);
    expect(JSON.stringify(answered.body)).not.toContain('expires_at');
  });

  it('a start that waited without signal says when it was done, by the time between the phone\'s two hours; nothing else does', async () => {
    const when = { done_at: '2026-01-01T07:00:00.000Z', sent_at: '2026-01-01T07:20:00.000Z' };
    await run({ tool: 'iniciar_despacho', args: { despachoId: 'd1' }, ...when }).expect(200);
    await run({ ...finish, ...when }).expect(200);
    const [start, end] = received.map((one) => one.data!);
    expect(Math.abs(Date.now() - 20 * 60_000 - Date.parse(String(start!.done_at)))).toBeLessThan(70_000);
    expect(start!.args).toEqual({ despachoId: 'd1' });
    expect(end).not.toHaveProperty('done_at');
  });

  it('from the space\'s ⚡ there is no channel', async () => {
    await run(queue).expect(200);
    expect(received[0]?.data).toMatchObject({ place: 'space' });
    expect(received[0]?.data).not.toHaveProperty('channel_id');
  });

  it('a refusal of Portal arrives whole: its code, its text, the field and what is missing', async () => {
    answer = { status: 422, body: { error: 'refused', code: 'falta_para_salir', message: 'Falta la temperatura de salida.', falta: rawDispatch().falta } };
    const answered = await run(finish).expect(200);
    expect(answered.body).toMatchObject({ code: 'falta_para_salir', message: 'Falta la temperatura de salida.', falta: [{ campo: 'temperatura' }, { campo: 'evidencia' }] });
  });

  it('busy says how long to wait, and a repeated one that it was already saved', async () => {
    answer = { status: 409, body: { error: 'busy', code: 'submit_in_progress', message: 'x', retry_after_s: 3 } };
    expect((await run(finish).expect(200)).body).toMatchObject({ code: 'submit_in_progress', retry_after_s: 3 });
    answer = { status: 200, body: { data: null, repeated: true } };
    expect((await run(finish).expect(200)).body).toEqual({ data: null, repeated: true });
  });

  it.each([[500, {}], [200, {}], [200, { data: [] }], [200, { ok: true }], [200, { repeated: true }], [200, { data: null }]])('silence is never an empty queue (%i)', async (status, body) => {
    answer = { status, body };
    expect((await run(queue).expect(200)).body).toMatchObject({ error: 'no_answer' });
  });
});

describe('who gets in', () => {
  it('turned off by the admin, it stops on the next read and on the next write', async () => {
    await run(queue).expect(200);
    await BotInstallationModel.updateOne({}, { $set: { [`${SETTING}.global`]: false } });
    await run(queue).expect(404);
    await run(finish).expect(404);
    expect(received).toHaveLength(1);
  });

  it('a member nobody chose, and somebody from outside, reach nothing', async () => {
    const [bea, carl] = await Promise.all(['51933333333', '51944444444'].map(async (phone) => (await UserModel.create({ phone, name: phone }))._id as Types.ObjectId));
    await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: bea, phone: '51933333333', role: 'member', status: 'active' });
    await BotInstallationModel.updateOne({}, { $set: { [`${SETTING}.who`]: { kind: 'people', userIds: [String(ana)] } } });
    await run(queue, bea).expect(404);
    await run(queue, carl).expect(404);
    expect(received).toHaveLength(0);
    const door = (who: Types.ObjectId) => request(app).get(`/api/workspaces/${spaceId}/dispatch/door`).set(auth(who)).expect(200);
    expect([(await door(ana)).body, (await door(bea!)).body]).toEqual([{ open: true }, { open: false }]);
  });

  it('never a guest, neither of the two kinds: the space\'s own, or who comes by a shared channel', async () => {
    const [own, shared] = await Promise.all(['51955555555', '51966666666'].map(async (phone) => (await UserModel.create({ phone, name: phone }))._id as Types.ObjectId));
    await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: own, phone: '51955555555', role: 'guest', status: 'active' });
    const other = await WorkspaceModel.create({ name: 'Otra', ownerId: shared, joinCode: 'OTRA-7K3P' });
    await WorkspaceMemberModel.create({ workspaceId: other._id, userId: shared, phone: '51966666666', role: 'owner', status: 'active' });
    await ChatModel.updateOne({ _id: plant }, { $push: { members: { $each: [{ userId: own, role: 'member' }, { userId: shared, role: 'member' }] } } });
    for (const who of [own!, shared!]) {
      await run(queue, who).expect(404);
      await run({ ...queue, chat_id: String(plant) }, who).expect(404);
    }
    await request(app).post(`/api/workspaces/${String(other._id)}/dispatch/tools`).set(auth(shared!)).send({ ...queue, request_id: REQUEST, chat_id: String(plant) }).expect(404);
    expect(received).toHaveLength(0);
  });

  it('hidden in the space: reads, and no write goes out', async () => {
    await WorkspaceMemberModel.updateOne({ userId: ana }, { $set: { hidden: true } });
    await run(queue).expect(200);
    await run(finish).expect(403);
    expect(received).toHaveLength(1);
  });

  it.each([{ tool: 'borrar_pedido' }, { tool: 'cola_de_despachos', args: [] }, { tool: 'cola_de_despachos', args: { x: 'a'.repeat(5_000) } }, { ...queue, request_id: 'x' }])('what is not one of the tools, or has no key, does not go out', async (body) => {
    await run(body as Record<string, unknown>).expect(400);
    expect(received).toHaveLength(0);
  });
});

describe('a photo that is not evidence', () => {
  const photo = (who = ana) => request(app).post(`/api/workspaces/${spaceId}/dispatch/photo`).set(auth(who)).attach('file', Buffer.from('not-a-real-jpeg'), { filename: 'a.jpg', contentType: 'image/jpeg' });
  const read = (photoId: string, who = ana) => request(app).post(`/api/workspaces/${spaceId}/dispatch/thermometer`).set(auth(who)).send({ photo_id: photoId });
  const start = (args: Record<string, unknown>) => run({ tool: 'produccion_de_planta', args: { empresaId: 'a', accion: 'comenzar', ...args } });
  beforeEach(() => configureFormFiles({ upload: async () => ({ ok: true, media: { url: 'https://s3.constroad.com/media/a.jpg' } }) as never }));

  it('starts the production with our signed address, the same on a resend, and never with one the phone wrote', async () => {
    const { fileId } = (await photo().expect(201)).body as { fileId: string };
    answer = { status: 200, body: { data: { produccion: {} } } };
    await start({ fotoId: fileId, fotoUrl: 'https://evil.example.com/x.jpg' }).expect(200);
    await start({ fotoId: fileId }).expect(200);
    const [first, second] = received.map((one) => one.data?.args as Record<string, string>);
    expect(first!.fotoUrl).toMatch(/\/api\/bots\/files\/[\w-]+\.[\w-]+$/);
    expect(first).toEqual({ empresaId: 'a', accion: 'comenzar', fotoUrl: first!.fotoUrl });
    expect(second).toEqual(first);
  });

  it('somebody else\'s photo, an old one or an odd id asks for another, without calling agentes', async () => {
    const { fileId } = (await photo()).body as { fileId: string };
    await FormFileModel.collection.updateOne({ _id: new Types.ObjectId(fileId) }, { $set: { createdAt: new Date(Date.now() - 15 * 60_000) } });
    await start({ fotoId: fileId }).expect(400);
    await FormFileModel.collection.updateOne({ _id: new Types.ObjectId(fileId) }, { $set: { createdAt: new Date(), userId: new Types.ObjectId() } });
    await start({ fotoId: fileId }).expect(400);
    await start({ fotoId: { $ne: null } }).expect(400);
    expect(received).toEqual([]);
  });

  it('the thermometer is read for who may, and anything but a reading is «write it»', async () => {
    const { fileId } = (await photo()).body as { fileId: string };
    answer = { status: 200, body: { temperature_c: 146, reason: null } };
    expect((await read(fileId).expect(200)).body).toEqual({ temperature_c: 146, reason: null });
    expect(received[0]).toMatchObject({ type: 'photo.read.requested', data: { kind: 'thermometer', user: { id: String(ana) }, file: { mime: 'image/jpeg' } } });
    answer = { status: 500, body: {} };
    expect((await read(fileId)).body).toEqual({ temperature_c: null, reason: 'unavailable' });
    const stranger = (await UserModel.create({ phone: '51933333333', name: 'X' }))._id as Types.ObjectId;
    expect((await read(fileId, stranger)).body).toEqual({ temperature_c: null, reason: 'unavailable' });
    await photo(stranger).expect(404);
    expect(received).toHaveLength(2);
  });
});

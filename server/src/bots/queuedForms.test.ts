import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotCommandRunModel, BotInstallationModel } from './botModels.js';
import { openEveryItem } from './testItems.js';
import { doneAtOf } from './queuedForms.js';
import { configureFormFiles, FormFileModel } from './botForms.js';

/** A form kept on the phone without signal (José 17/12): one key, one run, one record. */
let mongo: MongoMemoryServer;
let hook: Server;
let hookUrl = '';
const app = buildApp({});
const received: { type: string; data: Record<string, unknown> }[] = [];
let reply: (event: { type: string; data: Record<string, unknown> }) => unknown = () => ({});
const stored = new Map<string, Buffer>();
let ana: Types.ObjectId;
let spaceId: Types.ObjectId;
let appId = '';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const owners = ['a', 'b'].map((id) => ({ const: id, title: id }));
const material = (extra: object = {}) => ({ id: 'registrar_recepcion_material', title: 'Ingreso', schema: { type: 'object', properties: { duenoId: { type: 'string', oneOf: owners, 'x-refresh': true }, ...extra, m3: { type: 'number', maximum: 500 }, fotos: { type: 'array', items: { type: 'string', format: 'uri' }, 'x-input': 'photo', minItems: 1, maxItems: 6 } }, required: ['duenoId', 'm3', 'fotos'] } });
const withMaterial = material({ materialId: { type: 'string', oneOf: [{ const: 'm1', title: 'Arena' }] } });

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_queued_forms'));
  hook = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const event = { type: String(req.headers['x-lilachat-event']), data: JSON.parse(body).data };
      received.push(event);
      const said = reply(event);
      if (said === 'down') return void res.writeHead(500).end();
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(said));
    });
  });
  await new Promise<void>((resolve) => hook.listen(0, '127.0.0.1', resolve));
  hookUrl = `http://127.0.0.1:${(hook.address() as AddressInfo).port}/events`;
  configureFormFiles({
    upload: async ({ bytes }) => {
      const url = `/media/test/${stored.size + 1}`;
      stored.set(url, bytes);
      return { ok: true, media: { url, sizeBytes: bytes.length, storageName: 'x' } };
    },
    read: async (url) => stored.get(url) ?? null,
  });
});
afterAll(async () => {
  hook.close();
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  received.length = 0;
  reply = (event) => (event.type === 'form.submitted' ? { text: 'Ingreso registrado' } : { response_type: 'form', form: event.data.refresh ? withMaterial : material() });
  await Promise.all([UserModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, BotCommandRunModel, FormFileModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  ana = (await UserModel.create({ phone: '51987654321', name: 'Ana' }))._id;
  spaceId = (await WorkspaceModel.create({ name: 'QA', ownerId: ana, joinCode: 'QAQA-7K3P' }))._id;
  await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: ana, phone: '51987654321', role: 'member', status: 'active' });
  const bot = await BotAppModel.create({ clientId: 'lca_qa', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://qa.example.com/v'], webhookUrl: hookUrl, commands: [], shortcuts: [{ key: 'registrar_recepcion_material', name: 'Ingreso de material' }] });
  appId = String(bot._id);
  await BotInstallationModel.create({ appId: bot._id, workspaceId: spaceId, botUserId: new Types.ObjectId(), tokenHash: 'hash', signingSecret: 'qa', installedBy: ana });
  await openEveryItem();
});

const KEY = '0b9f2c1e-4c55-4d6a-9a6e-3f1f6f0a1b2c';
const as = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: 'd', email: 'x' })}` });
const space = (what: string) => `/api/workspaces/${spaceId}/${what}`;
const post = (what: string, body: object) => request(app).post(space(what)).set(as(ana)).send(body);
const draft = { duenoId: 'a', materialId: 'm1', m3: '15' };
const openKept = (key = KEY) => post('queued-forms', { app_id: appId, shortcut: 'registrar_recepcion_material', forms: 3, send_key: key, draft });
const upload = async (commandId: string) => (await request(app).post(space(`commands/${commandId}/files`)).set(as(ana)).field({ stamp: 'taken', takenAt: new Date(Date.now() - 7_200_000).toISOString() }).attach('file', JPEG, { filename: 'f.jpg', contentType: 'image/jpeg' }).expect(201)).body.fileId as string;
const sendKept = (commandId: string, fileId: string, extra: object = {}) => post(`commands/${commandId}/form`, { values: { ...draft, fotos: [fileId] }, ...extra });
const submits = () => received.filter((event) => event.type === 'form.submitted');

describe('a form sent by the queue of the phone', () => {
  it('opens its run, reloads the lists of the company picked, and the app hears when it was done', async () => {
    const opened = (await openKept().expect(200)).body;
    expect(opened).toMatchObject({ outcome: 'form', response: { form: { schema: { properties: { materialId: {} } } } } });
    const now = Date.now();
    const saved = await sendKept(opened.commandId, await upload(opened.commandId), { done_at: new Date(now - 7_200_000).toISOString(), sent_at: new Date(now).toISOString() }).expect(200);
    expect(saved.body).toMatchObject({ outcome: 'ephemeral', response: { text: 'Ingreso registrado' } });
    const { done_at: doneAt, command_id: commandId, photos } = submits()[0]!.data as { done_at: string; command_id: string; photos: { taken_at: string }[] };
    expect(commandId).toBe(opened.commandId);
    expect(Math.abs(Date.parse(doneAt) - (now - 7_200_000))).toBeLessThan(5_000);
    expect(Date.now() - Date.parse(photos[0]!.taken_at)).toBeGreaterThan(7_000_000);
  });

  it('the answer lost: opened again with its key it says it was answered, and the app is not called twice', async () => {
    const { commandId } = (await openKept()).body;
    await sendKept(commandId, await upload(commandId)).expect(200);
    const again = (await openKept().expect(200)).body;
    expect(again).toMatchObject({ commandId, answered: true, response: { text: 'Ingreso registrado' } });
    expect(submits()).toHaveLength(1);
  });

  it('sent and nobody knows: hours later it is the same run, its lists are not asked again and the photo has a live address', async () => {
    const { commandId } = (await openKept()).body;
    const fileId = await upload(commandId);
    reply = () => 'down';
    expect((await sendKept(commandId, fileId).expect(200)).body.outcome).toBe('failed');
    await BotCommandRunModel.updateOne({ _id: commandId }, { $set: { photosSignedAt: new Date(Date.now() - 3 * 3_600_000) } });
    expect((await BotCommandRunModel.findById(commandId).lean())!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 28 * 86_400_000);
    received.length = 0;
    expect((await openKept().expect(200)).body).toMatchObject({ commandId, outcome: 'form' });
    expect(received).toEqual([]);
    reply = () => ({ text: 'Ingreso registrado' });
    await sendKept(commandId, fileId).expect(200);
    const url = ((submits()[0]!.data.values as { fotos: string[] }).fotos[0]!);
    await request(app).get(new URL(url).pathname).expect(200);
  });

  it('a run that expired before anything was sent opens again with the same id, so the app still knows it', async () => {
    const first = (await post('shortcuts', { app_id: appId, shortcut: 'registrar_recepcion_material', forms: 3, send_key: KEY }).expect(200)).body.commandId;
    await BotCommandRunModel.deleteMany({});
    expect((await openKept()).body.commandId).toBe(first);
  });

  it('the app tells apart what passes and what nobody knows', async () => {
    const { commandId } = (await openKept()).body;
    const fileId = await upload(commandId);
    reply = () => ({ errors: { _: 'Portal no responde.' }, code: 'unavailable', retry_after_s: 600 });
    expect((await sendKept(commandId, fileId).expect(422)).body).toMatchObject({ code: 'unavailable', retry_after_s: 600 });
    reply = () => ({ errors: { _: 'No sé si alcanzó a guardarlo.' }, code: 'unconfirmed' });
    expect((await sendKept(commandId, fileId).expect(422)).body).toMatchObject({ code: 'unconfirmed' });
    expect((await BotCommandRunModel.findById(commandId).lean())!.submittedAt).toBeInstanceOf(Date);
    reply = () => ({ errors: { m3: 'Es mucho.' } });
    expect((await sendKept(commandId, fileId).expect(422)).body).toEqual({ errors: { m3: 'Es mucho.' } });
    expect((await BotCommandRunModel.findById(commandId).lean())!.submittedAt).toBeUndefined();
  });

  it('who lost the access cannot send what was waiting; another person\'s key is another run', async () => {
    const { commandId } = (await openKept()).body;
    await WorkspaceMemberModel.updateOne({ userId: ana }, { $set: { status: 'removed' } });
    await openKept().expect(404);
    const other = (await UserModel.create({ phone: '51900000001', name: 'Otro' }))._id;
    await request(app).post(space(`commands/${commandId}/form`)).set(as(other)).send({ values: {} }).expect(404);
    await post('queued-forms', { app_id: appId, shortcut: 'x', send_key: 'corta' }).expect(400);
  });
});

describe('when it was done', () => {
  const NOW = Date.parse('2026-12-17T15:00:00Z');
  it('a phone with a wrong clock moves nothing: only the time between counts', () => {
    expect(doneAtOf({ done_at: '2020-01-01T07:00:00Z', sent_at: '2020-01-01T09:00:00Z' }, NOW)).toBe('2026-12-17T13:00:00.000Z');
    expect(doneAtOf({ done_at: '2026-12-17T16:00:00Z', sent_at: '2026-12-17T15:00:00Z' }, NOW)).toBe('2026-12-17T15:00:00.000Z');
  });
  it('a form sent as always says nothing, and neither does one from over a month ago', () => {
    expect(doneAtOf({ values: {} }, NOW)).toBeNull();
    expect(doneAtOf({ done_at: '2026-11-01T00:00:00Z', sent_at: '2026-12-17T15:00:00Z' }, NOW)).toBeNull();
  });
});

describe('the copies the phone keeps ahead', () => {
  const ask = (shortcuts: string[]) => post('form-copies', { app_id: appId, shortcuts });
  it('only the forms this person may use here, each with the lists of its companies; a broken one is left out', async () => {
    reply = () => ({ forms: [{ shortcut: 'registrar_recepcion_material', form: material(), variants: [{ values: { duenoId: 'a' }, form: withMaterial }, { values: { duenoId: 'b' }, form: { title: 'rota' } }] }, { shortcut: 'registrar_pago', form: material() }] });
    const { forms } = (await ask(['registrar_recepcion_material', 'registrar_pago']).expect(200)).body;
    expect(received).toMatchObject([{ type: 'forms.prefetch', data: { channel: null, shortcuts: ['registrar_recepcion_material'] } }]);
    expect(forms).toHaveLength(1);
    expect(forms[0].variants).toMatchObject([{ values: { duenoId: 'a' } }]);
    expect(await BotCommandRunModel.countDocuments()).toBe(0);
  });
  it('an app that is down, or turned off here, gives none', async () => {
    reply = () => 'down';
    expect((await ask(['registrar_recepcion_material'])).body.forms).toEqual([]);
    received.length = 0;
    await BotInstallationModel.updateOne({}, { $set: { itemSettings: {} }, $unset: { x: 1 } });
    await BotAppModel.updateOne({}, { $set: { shortcuts: [] } });
    expect((await ask(['registrar_recepcion_material'])).body.forms).toEqual([]);
    expect(received).toEqual([]);
  });
});

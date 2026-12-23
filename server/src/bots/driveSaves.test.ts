import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import type { CommandOutcome, DriveUpload, FormRunDeps } from '@lilachat/shared';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';
import { ClientChannelModel } from './botClients.js';
import { configureDriveSaves, DRIVE_MOVE_TOOL, DRIVE_UPLOAD_TOOL } from './driveSaves.js';

/** «Guardar en el Drive del servicio» (José 22/12): from our disk to Portal, server to server; the bubble learns where. */
let mongo: MongoMemoryServer;
let jose: Types.ObjectId;
let outsider: Types.ObjectId;
let spaceId: Types.ObjectId;
let chatId: Types.ObjectId;
let calls: { tool: string; serviceId: string; context: Record<string, string> }[] = [];
let sent: { name: string; mime: string; key: string }[] = [];
let emitted: { event: string; frame: { seq: number; driveCopy: { status: string } | null } }[] = [];
let toolRefusal: string | null = null;
const app = buildApp();
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' })}` });
const save = (who: Types.ObjectId, body: object) => request(app).post(`/api/workspaces/${spaceId}/clients/cli-cvs/drive-saves`).set(auth(who)).send(body);
const ticket: DriveUpload = { url: 'https://constroad.com/api/public/service-drive-upload/t1', method: 'POST', fields: { a: '1' }, fileField: 'file', expiresAt: '2099-01-01T00:00:00.000Z', maxBytes: 50_000_000, maxSeconds: 60, mimeTypes: ['image/jpeg', 'video/mp4'] };
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Waits for the background upload to finish: a fixed 30 ms lost the race while the whole suite ran (23/12). */
async function settle(): Promise<void> {
  await pause(30);
  for (let tries = 0; tries < 100 && (await MessageModel.exists({ 'driveCopy.status': 'saving' })); tries += 1) await pause(20);
}

function fakeRunner(_asked: unknown, where: { serviceId: string }, tool: string, context: Record<string, string>): FormRunDeps {
  calls.push({ tool, serviceId: where.serviceId, context });
  const outcome: CommandOutcome = toolRefusal
    ? { commandId: 'c1', appId: 'a', appName: 'Portal', outcome: 'failed', message: toolRefusal }
    : { commandId: 'c1', appId: 'a', appName: 'Portal', outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Listo', ...(tool === DRIVE_UPLOAD_TOOL ? { upload: ticket } : {}) } };
  return { open: async () => ({ ok: true, data: { ...outcome, outcome: 'form' } }), submit: async () => ({ ok: true, outcome }), notice: async () => null };
}

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_drive_saves_test'));
  configureDriveSaves({
    runner: fakeRunner as never,
    send: async (_upload, file, key) => {
      sent.push({ name: file.name, mime: file.mime, key });
      return { status: 201, mediaId: `m-${sent.length}` };
    },
    read: async (url) => (url.includes('perdido') ? null : Buffer.from('bytes')),
    emit: (_members, event, frame) => emitted.push({ event, frame: frame as never }),
    now: () => new Date('2026-12-22T14:30:00.000Z'),
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  calls = [];
  sent = [];
  emitted = [];
  toolRefusal = null;
  await Promise.all([UserModel, ChatModel, MessageModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, ClientChannelModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  [jose, outsider] = (await UserModel.create([{ phone: '51902049935', name: 'José' }, { phone: '51911111111', name: 'Otro' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId];
  spaceId = (await WorkspaceModel.create({ name: 'Test', ownerId: jose, joinCode: 'TEST-7K3P' }))._id;
  await WorkspaceMemberModel.create([{ workspaceId: spaceId, userId: jose, phone: '51902049935', role: 'owner', status: 'active' }, { workspaceId: spaceId, userId: outsider, phone: '51911111111', role: 'member', status: 'active' }]);
  const botUser = (await UserModel.create({ phone: 'bot-portal', name: 'Portal' }))._id;
  const appDoc = await BotAppModel.create({ clientId: 'lca_portal', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://agentes.example.com/cb'], webhookUrl: 'https://agentes.example.com/hook' });
  await BotInstallationModel.create({ appId: appDoc._id, workspaceId: spaceId, botUserId: botUser, tokenHash: 'h1', signingSecret: 'secret', installedBy: jose });
  chatId = (await ChatModel.create({ kind: 'group', name: 'constructora-via-sur', workspaceId: spaceId, channel: { visibility: 'private' }, members: [{ userId: botUser, role: 'member' }, { userId: jose, role: 'admin' }], lastSeq: 4 }))._id;
  await ClientChannelModel.create({ workspaceId: spaceId, appId: appDoc._id, clientId: 'cli-cvs', chatId, name: 'Constructora Vía Sur', services: [{ id: 'srv-318', name: 'Imprimación', status: 'in_progress' }, { id: 'srv-320', name: 'Base', status: 'in_progress' }] });
  const at = new Date('2026-12-22T14:12:04.000Z');
  await MessageModel.create([
    { chatId, seq: 1, senderId: jose, clientKey: 'k1', kind: 'image', media: { mediaId: 'i1', url: '/media/c/1.jpg', mime: 'image/jpeg' }, at },
    { chatId, seq: 2, senderId: jose, clientKey: 'k2', kind: 'video', media: { mediaId: 'v1', url: '/media/c/2.mp4', mime: 'video/mp4' }, at },
    { chatId, seq: 3, senderId: jose, clientKey: 'k3', kind: 'text', body: 'hola', at },
    { chatId, seq: 4, senderId: jose, clientKey: 'k4', kind: 'image', media: { mediaId: 'i2', url: '/media/c/perdido.jpg', mime: 'image/jpeg' }, at },
  ]);
});

describe('saving chat files to a service Drive', () => {
  it('answers at once with «saving», then each file goes up to its folder with its name and the bubble learns it', async () => {
    // Act
    const response = await save(jose, { seqs: [1, 2], serviceId: 'srv-318', folder: ['Fotos de obra', '22 dic'], names: ['Riego km 2', ''] }).expect(202);
    await settle();
    // Assert
    expect(response.body.copies.map((one: { driveCopy: { status: string } }) => one.driveCopy.status)).toEqual(['saving', 'saving']);
    expect(calls).toEqual([
      { tool: DRIVE_UPLOAD_TOOL, serviceId: 'srv-318', context: { carpeta: 'Fotos de obra/22 dic' } },
      { tool: DRIVE_UPLOAD_TOOL, serviceId: 'srv-318', context: { carpeta: 'Fotos de obra/22 dic' } },
    ]);
    expect(sent).toEqual([
      { name: 'Riego km 2.jpg', mime: 'image/jpeg', key: `chat-${chatId}-1` },
      { name: 'VID_20261222_091204.mp4', mime: 'video/mp4', key: `chat-${chatId}-2` },
    ]);
    const stored = await MessageModel.find({ chatId, seq: { $in: [1, 2] } }).sort({ seq: 1 }).lean();
    expect(stored.map((one) => one.driveCopy)).toEqual([
      expect.objectContaining({ serviceId: 'srv-318', folder: ['Fotos de obra', '22 dic'], name: 'Riego km 2', status: 'done', mediaId: 'm-1', by: String(jose) }),
      expect.objectContaining({ name: 'VID_20261222_091204', status: 'done', mediaId: 'm-2' }),
    ]);
    expect(emitted.map((one) => [one.event, one.frame.seq, one.frame.driveCopy?.status])).toEqual([['msg.driveCopy', 1, 'saving'], ['msg.driveCopy', 2, 'saving'], ['msg.driveCopy', 1, 'done'], ['msg.driveCopy', 2, 'done']]);
  });

  it('the root of the Drive sends no folder: Portal takes it as it does today', async () => {
    await save(jose, { seqs: [1], serviceId: 'srv-318', folder: [], names: [''] }).expect(202);
    await settle();
    expect(calls[0]?.context).toEqual({});
  });

  it('a file already there is not sent again; one already in a Drive is moved, not duplicated', async () => {
    // Arrange
    await save(jose, { seqs: [1], serviceId: 'srv-318', folder: ['Fotos'], names: ['Riego'] });
    await settle();
    calls = [];
    sent = [];
    // Act
    await save(jose, { seqs: [1], serviceId: 'srv-318', folder: ['Fotos'], names: ['Riego'] }).expect(200);
    const moved = await save(jose, { seqs: [1], serviceId: 'srv-320', folder: ['Planos'], names: ['Riego final'] }).expect(200);
    // Assert
    expect(sent).toEqual([]);
    expect(calls).toEqual([{ tool: DRIVE_MOVE_TOOL, serviceId: 'srv-318', context: { archivoId: 'm-1', servicioDestinoId: 'srv-320', nombre: 'Riego final.jpg', carpeta: 'Planos' } }]);
    expect(moved.body.copies[0].driveCopy).toEqual(expect.objectContaining({ serviceId: 'srv-320', folder: ['Planos'], name: 'Riego final', status: 'done', mediaId: 'm-1' }));
  });

  it('a move to the root says so: without a folder Portal would keep the old one', async () => {
    await save(jose, { seqs: [1], serviceId: 'srv-318', folder: ['Fotos'], names: ['Riego'] });
    await settle();
    calls = [];
    await save(jose, { seqs: [1], serviceId: 'srv-318', folder: [], names: ['Riego'] }).expect(200);
    expect(calls[0]?.context).toEqual(expect.objectContaining({ carpeta: '' }));
  });

  it('Portal refusing the move leaves the file where it was and says why', async () => {
    await save(jose, { seqs: [1], serviceId: 'srv-318', folder: ['Fotos'], names: ['Riego'] });
    await settle();
    toolRefusal = 'Ese archivo ya no está en el Drive.';
    const response = await save(jose, { seqs: [1], serviceId: 'srv-320', folder: [], names: ['Riego'] }).expect(409);
    expect(response.body.message).toBe('Ese archivo ya no está en el Drive.');
    expect((await MessageModel.findOne({ chatId, seq: 1 }).lean())?.driveCopy).toEqual(expect.objectContaining({ serviceId: 'srv-318', folder: ['Fotos'] }));
  });

  it('a file our disk no longer has, or a ticket Portal refuses, is a failed copy with its reason', async () => {
    await save(jose, { seqs: [4], serviceId: 'srv-318', folder: [], names: [''] }).expect(202);
    await settle();
    expect((await MessageModel.findOne({ chatId, seq: 4 }).lean())?.driveCopy).toEqual(expect.objectContaining({ status: 'failed', message: 'No se encontró el archivo en el chat.' }));
    toolRefusal = 'Portal no permitió subir.';
    await save(jose, { seqs: [1], serviceId: 'srv-318', folder: [], names: [''] }).expect(202);
    await settle();
    expect((await MessageModel.findOne({ chatId, seq: 1 }).lean())?.driveCopy).toEqual(expect.objectContaining({ status: 'failed', message: 'Portal no permitió subir.' }));
  });

  it('only photos, videos and documents of this channel, only for its members, only to its services', async () => {
    await save(jose, { seqs: [3], serviceId: 'srv-318', folder: [], names: [''] }).expect(400);
    await save(jose, { seqs: [9], serviceId: 'srv-318', folder: [], names: [''] }).expect(400);
    await save(jose, { seqs: [1], serviceId: 'srv-318', folder: ['a/b'], names: [''] }).expect(400);
    await save(outsider, { seqs: [1], serviceId: 'srv-318', folder: [], names: [''] }).expect(404);
    await save(jose, { seqs: [1], serviceId: 'srv-999', folder: [], names: [''] }).expect(404);
    expect(calls).toEqual([]);
  });
});

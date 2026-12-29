import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { WHATSAPP_OWN_LINE_NAME, type FormRunDeps } from '@lilachat/shared';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';
import { ClientChannelModel } from './botClients.js';
import { ClientWhatsappEntryModel, configureClientWhatsapp } from './clientWhatsapp.js';

/** José 28/12, CORPORACION COPSAC · OBRA AUCALLAMA: a «@+51…» of a phone Obrix knows reads «@Name» in the tab. */
let mongo: MongoMemoryServer;
let jose: Types.ObjectId;
let spaceId: Types.ObjectId;
const NOW = new Date('2026-12-28T22:45:00.000Z');
const GROUP = { id: '120363000000000003@g.us', name: 'OBRA AUCALLAMA' };
const AUCALLAMA = '@+51940288742 @Jr porfavor su apoyo a @+51903440371 ya estan por llegar a esa zona';
const app = buildApp();
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' })}` });
const base = () => `/api/workspaces/${spaceId}/clients/cli-copsac/whatsapp`;
const runner = (): FormRunDeps => ({ open: async () => ({ ok: false }), submit: async () => ({ ok: false }), notice: async () => null }) as never;

type Said = { body: string; name: string; phone?: string; minutesAgo: number };
type ShownGroup = { messages: { text?: string; author: string | null }[]; people: { name: string; phone?: string }[] };

/** The group's mirror that agentes keeps, in a space of the same owner. */
async function mirror(said: Said[]): Promise<void> {
  const space = (await WorkspaceModel.create({ name: 'Dali', ownerId: jose, joinCode: `D-${new Types.ObjectId()}` }))._id;
  const chat = (await ChatModel.create({ kind: 'group', name: 'Espejo', workspaceId: space, channel: { visibility: 'private' }, whatsappId: GROUP.id, members: [], lastSeq: said.length }))._id;
  await MessageModel.create(said.map((one, index) => ({ chatId: chat, seq: index + 1, senderId: new Types.ObjectId(), clientKey: `m-${index}`, kind: 'text' as const, body: one.body, prospect: { name: one.name, ...(one.phone ? { phone: one.phone } : {}) }, at: new Date(NOW.getTime() - one.minutesAgo * 60_000) })));
}

async function readGroup(): Promise<ShownGroup> {
  const reply = await request(app).get(base()).set(auth(jose));
  expect(reply.status).toBe(200);
  return reply.body.group as ShownGroup;
}

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_client_whatsapp_mentions_test'));
  configureClientWhatsapp({ runner: runner as never, emit: () => undefined, now: () => NOW, fileUrl: (id) => `https://obrix.example.com/api/bots/files/${id}` });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([UserModel, ChatModel, MessageModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, ClientChannelModel, ClientWhatsappEntryModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  const [owner, rosa, hidden] = (await UserModel.create([{ phone: '902049935', name: 'José' }, { phone: '903440371', name: 'Rosa Quispe' }, { phone: '51955555555', name: 'Soporte' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId, Types.ObjectId];
  jose = owner;
  spaceId = (await WorkspaceModel.create({ name: 'COPSAC', ownerId: jose, joinCode: 'TEST-M3NT' }))._id;
  await WorkspaceMemberModel.create([
    { workspaceId: spaceId, userId: jose, phone: '902049935', role: 'owner', status: 'active' },
    { workspaceId: spaceId, userId: rosa, phone: '903440371', role: 'member', status: 'active' },
    { workspaceId: spaceId, userId: hidden, phone: '51955555555', role: 'admin', status: 'active', hidden: true },
  ]);
  const appDoc = await BotAppModel.create({ clientId: 'lca_portal', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://agentes.example.com/cb'], webhookUrl: 'https://agentes.example.com/hook' });
  await BotInstallationModel.create({ appId: appDoc._id, workspaceId: spaceId, botUserId: new Types.ObjectId(), tokenHash: 'h1', signingSecret: 'secret', installedBy: jose });
  const chatId = (await ChatModel.create({ kind: 'group', name: 'corporacion-copsac', workspaceId: spaceId, channel: { visibility: 'private' }, members: [{ userId: jose, role: 'admin' }], lastSeq: 0 }))._id;
  await ClientChannelModel.create({ workspaceId: spaceId, appId: appDoc._id, clientId: 'cli-copsac', chatId, name: 'CORPORACION COPSAC', whatsappGroup: GROUP, services: [] });
});

describe('mentions in the group read in the tab (José 28/12)', () => {
  it('a phone of someone who wrote in the group takes their name; a member of the space takes theirs', async () => {
    // Arrange: Ing. Pérez wrote in the group; Rosa never did, but is a member of the space.
    await mirror([{ body: 'Ya salgo', name: 'Ing. Pérez', phone: '51940288742', minutesAgo: 10 }, { body: AUCALLAMA, name: 'Jr', phone: '51900000001', minutesAgo: 5 }]);
    // Act
    const group = await readGroup();
    // Assert
    expect(group.messages.map((one) => one.text)).toEqual(['Ya salgo', '@Ing. Pérez @Jr porfavor su apoyo a @Rosa Quispe ya estan por llegar a esa zona']);
    expect(group.people).toEqual([{ name: 'Jr', phone: '51900000001' }, { name: 'Ing. Pérez', phone: '51940288742' }]);
  });

  it('an unknown phone, a hidden member and a spaced number that matches nobody stay as they came', async () => {
    // Arrange
    const said = ['Avisa a @+51 911 222 333 y a @+51955555555', 'Llegó el volquete'];
    await mirror(said.map((body, index) => ({ body, name: 'Jr', phone: '51900000001', minutesAgo: 5 - index })));
    // Act / Assert
    expect((await readGroup()).messages.map((one) => one.text)).toEqual(said);
  });

  it('the group\'s own name wins over the member\'s, and a spaced mention reads too', async () => {
    // Arrange: Rosa wrote in the group under another WhatsApp name.
    await mirror([{ body: 'Aquí', name: 'Rosa Q. (obra)', phone: '51903440371', minutesAgo: 10 }, { body: 'Gracias @+51 903 440 371', name: 'Jr', phone: '51900000001', minutesAgo: 5 }]);
    // Act / Assert
    expect((await readGroup()).messages.map((one) => one.text)).toEqual(['Aquí', 'Gracias @Rosa Q. (obra)']);
  });

  it('the echo of a text Obrix sent with a mention still merges: the names come after the merging', async () => {
    // Arrange: Obrix sent «Avisa a @+51940288742»; the mirror got it back from the line itself.
    const text = 'Avisa a @+51940288742';
    await ClientWhatsappEntryModel.create({ workspaceId: spaceId, clientId: 'cli-copsac', kind: 'text', text, files: [], groupKey: GROUP.id, groupName: GROUP.name, byId: jose, byName: 'José', status: 'sent', at: new Date(NOW.getTime() - 4 * 60_000) });
    await mirror([{ body: 'Ya salgo', name: 'Ing. Pérez', phone: '51940288742', minutesAgo: 10 }, { body: text, name: WHATSAPP_OWN_LINE_NAME, minutesAgo: 3.9 }]);
    // Act
    const reply = await request(app).get(base()).set(auth(jose));
    // Assert
    expect((reply.body.group as ShownGroup).messages.map((one) => one.text)).toEqual(['Ya salgo']);
    expect((reply.body.log as { text?: string }[]).map((one) => one.text)).toEqual([text]);
  });
});

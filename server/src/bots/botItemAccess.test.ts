import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import type { BotCard } from '@lilachat/shared';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { SharedChannelModel } from '../sharedChannelModel.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotCommandRunModel, BotDeliveryModel, BotInstallationModel } from './botModels.js';
import { configureCommands } from './botCommands.js';
import { forgetBots } from './botRegistry.js';
import { installApp } from './botInstall.js';
import { migrateItemsToAllOff } from './botItems.js';
import { ClientChannelModel } from './botClients.js';

/**
 * Who may use each command and action, and where (José, 28/10, agentes
 * `specs/COMANDOS-Y-HORARIOS.spec.md` §2): untouched is off everywhere, once
 * on only admins until the admin widens it, the app's own 1:1 too, and the
 * server refuses at invoke time what the menu would not offer.
 */
let mongo: MongoMemoryServer;
const app = buildApp({});
let jose: Types.ObjectId;
let ana: Types.ObjectId;
let luis: Types.ObjectId;
let spaceId: Types.ObjectId;
let planta: Types.ObjectId;
let appId: string;
let hook: Server;
let hookUrl = '';
let heard: string[] = [];
const asUser = (userId: () => Types.ObjectId) => ({ get Authorization() { return `Bearer ${signSession({ userId: String(userId()), deviceId: `d-${userId()}`, email: 'x' })}`; } });
const asJose = asUser(() => jose);
const asAna = asUser(() => ana);
const asLuis = asUser(() => luis);
type Who = typeof asJose;

const items = () => `/api/workspaces/${spaceId}/apps/${appId}/items`;
const enable = (settings: Record<string, unknown>) => request(app).put(items()).set(asJose).send({ items: settings }).expect(200);
const offered = async (as: Who, query: string) => {
  const groups = (await request(app).get(`/api/workspaces/${spaceId}/commands${query}`).set(as).expect(200)).body.groups as { commands: { command: string }[]; shortcuts: { key: string }[] }[];
  return groups.flatMap((group) => [...group.commands.map((entry) => `/${entry.command}`), ...group.shortcuts.map((entry) => entry.key)]);
};
const run = (as: Who, chatId: Types.ObjectId | string) => request(app).post(`/api/chats/${chatId}/commands`).set(as).send({ app_id: appId, command: 'clima', text: '' });
const directOf = async (as: Who) => (await request(app).post(`/api/workspaces/${spaceId}/apps/${appId}/chat`).set(as).expect(200)).body.chatId as string;

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_bot_item_access'));
  hook = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => { body += chunk.toString(); });
    req.on('end', () => {
      heard.push(body);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ text: 'Soleado, 24 °C' }));
    });
  });
  await new Promise<void>((resolve) => hook.listen(0, '127.0.0.1', resolve));
  hookUrl = `http://127.0.0.1:${(hook.address() as AddressInfo).port}/events`;
  configureCommands({ answerTimeoutMs: 2000, notify: () => undefined });
});
afterAll(async () => {
  hook.close();
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  heard = [];
  forgetBots();
  await Promise.all([UserModel, ChatModel, MessageModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, BotDeliveryModel, BotCommandRunModel, ClientChannelModel, SharedChannelModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  [jose, ana, luis] = (await UserModel.create([{ phone: '902049935', name: 'José' }, { phone: '987654321', name: 'Ana' }, { phone: '987654322', name: 'Luis' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId, Types.ObjectId];
  spaceId = (await WorkspaceModel.create({ name: 'INFRAMAQ', ownerId: jose, joinCode: 'INFR-7K3P' }))._id;
  await WorkspaceMemberModel.create([
    { workspaceId: spaceId, userId: jose, phone: '902049935', role: 'owner', status: 'active' },
    { workspaceId: spaceId, userId: ana, phone: '987654321', role: 'member', status: 'active' },
    { workspaceId: spaceId, userId: luis, phone: '987654322', role: 'member', status: 'active' },
  ]);
  planta = (await ChatModel.create({ kind: 'group', name: 'planta', workspaceId: spaceId, channel: { visibility: 'public' }, members: [{ userId: jose, role: 'admin' }, { userId: ana, role: 'member' }, { userId: luis, role: 'member' }], lastSeq: 0 }))._id;
  const bot = await BotAppModel.create({ clientId: 'lca_inframaq', clientSecretHash: 'x', name: 'Inframaq', redirectUris: ['https://agentes.example.com/vuelta'], webhookUrl: hookUrl, commands: [{ command: 'clima', description: 'Clima de hoy' }], shortcuts: [{ key: 'marcar_asistencia', name: 'Marcar asistencia' }] });
  appId = String(bot._id);
  await installApp({ app: bot.toObject(), workspaceId: spaceId, installedBy: jose });
});

describe('untouched, everything is off (José, 28/10)', () => {
  it('nobody is offered anything, and invoking anyway is refused with why', async () => {
    expect(await offered(asJose, `?chat=${planta}`)).toEqual([]);
    expect(await offered(asAna, '?place=space')).toEqual([]);
    expect(await offered(asAna, '')).toEqual([]);
    const refused = await run(asJose, planta).expect(403);
    expect(refused.body).toMatchObject({ error: 'not_allowed_here', message: 'No tienes permiso para usar /clima aquí. Pídeselo a un admin del espacio.' });
    expect((await request(app).post(`/api/workspaces/${spaceId}/shortcuts`).set(asJose).send({ app_id: appId, shortcut: 'marcar_asistencia' }).expect(403)).body.message).toBe('No tienes permiso para usar «Marcar asistencia» aquí. Pídeselo a un admin del espacio.');
  });

  it('the app\'s own 1:1 offers a member nothing', async () => {
    const direct = await directOf(asAna);
    expect(await offered(asAna, `?chat=${direct}`)).toEqual([]);
    await run(asAna, direct).expect(403);
  });

  it('in the app\'s own 1:1 a space admin sees and runs every command and action, all off (José 02/11)', async () => {
    // Arrange
    const direct = await directOf(asJose);
    // Act
    const mine = await offered(asJose, `?chat=${direct}`);
    // Assert
    expect(mine).toEqual(['/clima', 'marcar_asistencia']);
    expect((await run(asJose, direct).expect(200)).body).toMatchObject({ response: { text: 'Soleado, 24 °C' } });
    expect(await offered(asJose, `?chat=${planta}`)).toEqual([]);
  });
});

describe('turned on, only admins until the admin widens it', () => {
  it('in the channels: the admin uses it, a member neither sees it nor runs it', async () => {
    await enable({ 'command:clima': { channels: 'all' } });
    expect(await offered(asJose, `?chat=${planta}`)).toEqual(['/clima']);
    expect((await run(asJose, planta).expect(200)).body).toMatchObject({ outcome: 'ephemeral', response: { text: 'Soleado, 24 °C' } });
    expect(await offered(asAna, `?chat=${planta}`)).toEqual([]);
    await run(asAna, planta).expect(403);
  });

  it('«everyone» opens it to the members; «people» to the ones chosen, and the admins still', async () => {
    await enable({ 'command:clima': { channels: 'all', who: { kind: 'everyone' } } });
    await run(asAna, planta).expect(200);
    await enable({ 'command:clima': { who: { kind: 'people', userIds: [String(luis)] } } });
    expect(await offered(asLuis, `?chat=${planta}`)).toEqual(['/clima']);
    await run(asLuis, planta).expect(200);
    await run(asAna, planta).expect(403);
    await run(asJose, planta).expect(200);
  });

  it('the 1:1 with the app follows «direct», not the channels', async () => {
    await enable({ 'command:clima': { channels: 'all', who: { kind: 'everyone' } } });
    const direct = await directOf(asAna);
    expect(await offered(asAna, `?chat=${direct}`)).toEqual([]);
    await enable({ 'command:clima': { direct: true } });
    expect(await offered(asAna, `?chat=${direct}`)).toEqual(['/clima']);
    await run(asAna, direct).expect(200);
  });

  it('a client without a place (before R160) is offered what is on somewhere and allowed', async () => {
    await enable({ 'shortcut:marcar_asistencia': { global: true, who: { kind: 'everyone' } }, 'command:clima': { direct: true } });
    expect(await offered(asAna, '')).toEqual(['marcar_asistencia']);
    expect(await offered(asJose, '')).toEqual(['/clima', 'marcar_asistencia']);
  });
});

describe('the buttons of a client\'s channel need no switch (José 01/11: «ya lo aprobé» and he saw none)', () => {
  const clientChat = async () => {
    await BotAppModel.updateOne({ _id: appId }, { $push: { shortcuts: { $each: [{ key: 'crear_enlace_cliente', name: 'Crear enlace' }, { key: 'registrar_pago', name: 'Registrar pago' }] } } });
    forgetBots();
    const chatId = (await ChatModel.create({ kind: 'group', name: 'meridiana', workspaceId: spaceId, channel: { visibility: 'private' }, members: [{ userId: jose, role: 'admin' }, { userId: ana, role: 'member' }], lastSeq: 0 }))._id;
    await ClientChannelModel.create({ workspaceId: spaceId, appId, clientId: 'cli-1', chatId, name: 'MERIDIANA S.A.C.' });
    return chatId;
  };
  const press = (as: Who, scope: string, shortcut: string) => request(app).post(`${scope}/shortcuts`).set(as).send({ app_id: appId, shortcut });

  it('with everything off, an admin gets the link in a client\'s channel and the payment from the space; a member gets neither', async () => {
    // Arrange
    const chatId = await clientChat();
    // Act / Assert
    expect(await offered(asJose, `?chat=${chatId}`)).toEqual(['crear_enlace_cliente']);
    expect(await offered(asJose, '?place=space')).toEqual(['registrar_pago']);
    await press(asJose, `/api/chats/${chatId}`, 'crear_enlace_cliente').expect(200);
    await press(asJose, `/api/workspaces/${spaceId}`, 'registrar_pago').expect(200);
    expect(await offered(asAna, `?chat=${chatId}`)).toEqual([]);
    await press(asAna, `/api/workspaces/${spaceId}`, 'registrar_pago').expect(403);
  });

  it('«Quién puede usarlo» widens them; outside a client\'s channel they follow their switches', async () => {
    // Arrange
    const chatId = await clientChat();
    await enable({ 'shortcut:crear_enlace_cliente': { who: { kind: 'everyone' } } });
    // Act / Assert
    expect(await offered(asAna, `?chat=${chatId}`)).toEqual(['crear_enlace_cliente']);
    expect(await offered(asJose, `?chat=${planta}`)).toEqual([]);
    await press(asJose, `/api/chats/${planta}`, 'crear_enlace_cliente').expect(403);
  });
});

describe('the payment from the chat with the app (José 16/12): admins only, and the server says it', () => {
  const press = (as: Who, scope: string, values?: Record<string, unknown>) => request(app).post(`${scope}/shortcuts`).set(as).send({ app_id: appId, shortcut: 'registrar_pago', ...(values ? { values } : {}) });
  const open = { 'shortcut:registrar_pago': { global: true, channels: 'all', direct: true, who: { kind: 'everyone' } } };
  beforeEach(async () => {
    await BotAppModel.updateOne({ _id: appId }, { $push: { shortcuts: { key: 'registrar_pago', name: 'Registrar un pago' } } });
    forgetBots();
  });

  it('an admin has it there with every switch off; a member and a guest do not, with every switch on', async () => {
    const [own, anas, luiss] = [await directOf(asJose), await directOf(asAna), await directOf(asLuis)];
    expect(await offered(asJose, `?chat=${own}`)).toContain('registrar_pago');
    await press(asJose, `/api/chats/${own}`).expect(200);
    await enable(open);
    await WorkspaceMemberModel.updateOne({ workspaceId: spaceId, userId: luis }, { $set: { role: 'guest' } });
    expect(await offered(asAna, `?chat=${anas}`)).not.toContain('registrar_pago');
    heard = [];
    await press(asAna, `/api/chats/${anas}`).expect(403);
    await press(asLuis, `/api/chats/${luiss}`).expect(403);
    expect(heard).toEqual([]);
  });

  it('nobody in a channel; and from the space a member needs the service, a guest not even so', async () => {
    await enable(open);
    const service = { servicioId: '6a55249f52bccc1e40b75b87' };
    expect(await offered(asJose, `?chat=${planta}`)).not.toContain('registrar_pago');
    await press(asJose, `/api/chats/${planta}`).expect(403);
    await press(asAna, `/api/workspaces/${spaceId}`).expect(403);
    await press(asAna, `/api/workspaces/${spaceId}`, service).expect(200);
    await WorkspaceMemberModel.updateOne({ workspaceId: spaceId, userId: ana }, { $set: { role: 'guest' } });
    expect(await offered(asAna, '?place=space')).not.toContain('registrar_pago');
    await press(asAna, `/api/workspaces/${spaceId}`, service).expect(403);
  });
});

describe('the admin\'s «Comandos y acciones»', () => {
  it('reads direct and who for each item; only an admin saves; people must be members of the space', async () => {
    const rows = (await request(app).get(items()).set(asAna).expect(200)).body.items;
    expect(rows).toEqual([
      { kind: 'shortcut', key: 'marcar_asistencia', name: 'Marcar asistencia', global: false, channels: 'none', direct: false, who: { kind: 'admins' } },
      { kind: 'command', key: 'clima', name: '/clima', description: 'Clima de hoy', global: false, channels: 'none', direct: false, who: { kind: 'admins' } },
    ]);
    await request(app).put(items()).set(asAna).send({ items: { 'command:clima': { direct: true } } }).expect(403);
    const outsider = (await UserModel.create({ phone: '911111111', name: 'X' }))._id;
    const refused = await request(app).put(items()).set(asJose).send({ items: { 'command:clima': { who: { kind: 'people', userIds: [String(outsider)] } } } }).expect(400);
    expect(refused.body.message).toBe('Solo puedes elegir a miembros del espacio.');
  });
});

describe('the move to all off is a migration José approves, not the deploy', () => {
  it('an installation from before keeps working as it did: actions global, all channels, the 1:1, anyone', async () => {
    // Arrange
    await BotInstallationModel.updateMany({}, { $unset: { itemsV2: 1 } });
    const direct = await directOf(asAna);
    // Act
    const inChannel = await offered(asAna, `?chat=${planta}`);
    const inSpace = await offered(asAna, '?place=space');
    // Assert
    expect(inChannel).toEqual(['/clima', 'marcar_asistencia']);
    expect(inSpace).toEqual(['marcar_asistencia']);
    await run(asAna, planta).expect(200);
    await run(asAna, direct).expect(200);
  });

  it('the migration writes every item off and marks it, once; what an admin turned on before is off too', async () => {
    // Arrange
    await BotInstallationModel.updateMany({}, { $unset: { itemsV2: 1 } });
    await enable({ 'command:clima': { global: true } });
    // Act
    const first = await migrateItemsToAllOff();
    const again = await migrateItemsToAllOff();
    // Assert
    expect(first).toEqual({ installations: 1 });
    expect(again).toEqual({ installations: 0 });
    expect(await offered(asJose, `?chat=${planta}`)).toEqual([]);
    expect(await offered(asJose, '?place=space')).toEqual([]);
    await run(asAna, planta).expect(403);
  });
});

/** The card falls in #planta by its topic while /clima is off there: the tap said «ninguna app tiene comandos» (agentes, 05/11). */
describe('a row of a card the app posted here', () => {
  const line = '/clima 5/11/2026 en Ate';
  const card: BotCard = { title: 'Clima', fields: [], detail: { title: 'Distritos', blocks: [{ type: 'rows', rows: [{ label: 'Ate', value: '24°', tone: 'neutral', command: line }] }] } };
  const post = async (extra: Record<string, unknown> = {}) => {
    const { botUserId } = (await BotInstallationModel.findOne({ appId }).lean())!;
    await MessageModel.create({ chatId: planta, seq: 7, senderId: botUserId, clientKey: 'card-7', kind: 'text', body: 'Clima', card, ...extra });
  };
  const tap = (as: Who, body: object = { seq: 7, line }) => request(app).post(`/api/chats/${planta}/card-commands`).set(as).send(body);

  it('runs for an admin with the command off here, and the menu still does not offer it', async () => {
    // Arrange
    await post();
    // Act
    const answer = await tap(asJose).expect(200);
    // Assert
    expect(answer.body).toMatchObject({ outcome: 'ephemeral' });
    expect(JSON.parse(heard[0]!).data).toMatchObject({ command: 'clima', text: '5/11/2026 en Ate' });
    expect(await offered(asJose, `?chat=${planta}`)).toEqual([]);
  });

  it('who may use it still counts: a member the admin did not add is refused, and one added runs it', async () => {
    await post();
    expect((await tap(asAna).expect(403)).body.error).toBe('not_allowed_here');
    await enable({ 'command:clima': { who: { kind: 'people', userIds: [String(ana)] } } });
    await tap(asAna).expect(200);
    await tap(asLuis).expect(403);
  });

  it('a row the app opens runs for any member here, and the setting stays as it was (José, 05/11: «no hay data sensible alli»)', async () => {
    // Arrange
    const open: BotCard = { title: 'Clima', fields: [], blocks: [{ type: 'rows', rows: [{ label: 'Ate', value: '24°', tone: 'neutral', command: line, anyone: true }] }] };
    await post({ card: open });
    // Act
    await tap(asAna).expect(200);
    // Assert
    expect(JSON.parse(heard[0]!).data).toMatchObject({ command: 'clima', text: '5/11/2026 en Ate' });
    expect(await offered(asAna, `?chat=${planta}`)).toEqual([]);
  });

  it('a button with a line runs like a row, and who may use it still counts', async () => {
    // Arrange
    const button: BotCard = { title: 'Gasto', fields: [], actions: [{ id: 'completar', label: 'Completar', style: 'primary', value: '', command: line }] };
    await post({ card: button });
    // Act and assert
    await tap(asJose).expect(200);
    expect((await tap(asAna).expect(403)).body.error).toBe('not_allowed_here');
  });

  it('only what the card says: another line of the same command is not run', async () => {
    await post();
    const refused = await tap(asJose, { seq: 7, line: '/clima 6/11/2026 en Ate' }).expect(404);
    expect(refused.body.message).toBe('Esa fila ya no está en la tarjeta.');
    expect(heard).toEqual([]);
  });

  it('a person’s message, a deleted card or an uninstalled app run nothing', async () => {
    await post({ senderId: ana });
    await tap(asJose).expect(404);
    await MessageModel.deleteMany({});
    await post({ deletedAt: new Date() });
    await tap(asJose).expect(404);
    await MessageModel.deleteMany({});
    await post();
    await BotInstallationModel.updateMany({ appId }, { revokedAt: new Date() });
    await tap(asJose).expect(404);
    expect(heard).toEqual([]);
  });

  it('somebody outside the chat gets nothing, and a line the app has no command for neither', async () => {
    await post({ card: { ...card, detail: { title: 'D', blocks: [{ type: 'rows', rows: [{ label: 'Otro', value: '1', tone: 'neutral', command: '/kardex hoy' }] }] } } });
    await ChatModel.updateOne({ _id: planta }, { $pull: { members: { userId: luis } } });
    await tap(asLuis, { seq: 7, line: '/kardex hoy' }).expect(404);
    await tap(asJose, { seq: 7, line: '/kardex hoy' }).expect(404);
    expect(heard).toEqual([]);
  });

  it('nonsense in the request is a 404, not a crash', async () => {
    await tap(asJose, { seq: 'x', line }).expect(404);
    await tap(asJose, { seq: 7, line: 42 }).expect(404);
    await request(app).post('/api/chats/nada/card-commands').set(asJose).send({ seq: 7, line }).expect(404);
  });
});

/** José 15/11, #admin: «Ver PDF» answered «Hay 2 cotizaciones…» and tapping one said «/cotizacion no es un comando de este chat». */
describe('a row of an answer only the asker saw', () => {
  const line = '/clima 5/11/2026 en Ate';
  const card: BotCard = { title: 'Clima', fields: [], blocks: [{ type: 'rows', rows: [{ label: 'Ate', value: '24°', tone: 'neutral', command: line }] }] };
  const answered = async (extra: Record<string, unknown> = {}) => {
    const { _id } = (await BotInstallationModel.findOne({ appId }).lean())!;
    return String((await BotCommandRunModel.create({ installationId: _id, chatId: planta, workspaceId: spaceId, userId: jose, command: 'clima', responses: 1, answer: { card }, expiresAt: new Date(Date.now() + 60_000), ...extra }))._id);
  };
  const tap = (as: Who, runId: string, body: object = { line }) => request(app).post(`/api/chats/${planta}/commands/${runId}/line`).set(as).send(body);

  it('runs with the command off here, like a row of a card the app posted', async () => {
    // Arrange
    const runId = await answered();
    // Act
    const answer = await tap(asJose, runId).expect(200);
    // Assert
    expect(answer.body).toMatchObject({ outcome: 'ephemeral' });
    expect(JSON.parse(heard[0]!).data).toMatchObject({ command: 'clima', text: '5/11/2026 en Ate' });
    expect(await offered(asJose, `?chat=${planta}`)).toEqual([]);
  });

  it('who may use the command still counts', async () => {
    const runId = await answered({ userId: ana });
    expect((await tap(asAna, runId).expect(403)).body.error).toBe('not_allowed_here');
  });

  it('a line that is not on that answer, someone else’s answer or a run without one run nothing', async () => {
    const runId = await answered();
    expect((await tap(asJose, runId, { line: '/clima hoy' }).expect(404)).body.message).toBe('Esa fila ya no está en la respuesta.');
    await tap(asAna, runId).expect(404);
    await tap(asJose, await answered({ answer: undefined })).expect(404);
    await request(app).post(`/api/chats/${planta}/commands/nada/line`).set(asJose).send({ line }).expect(404);
    await tap(asJose, runId, { line: 42 }).expect(404);
    expect(heard).toEqual([]);
  });
});

/** José 16/12: a guest space's admin counted as an admin of the space that owns the channel, and could run its «solo admins» there. */
describe('a channel shared with another space: the role is the one in the space that owns it', () => {
  let guestSpace: Types.ObjectId;
  let nikole: Types.ObjectId;
  const asNikole = asUser(() => nikole);
  const onHere = (who: object) => enable({ 'command:clima': { global: false, direct: false, channels: [String(planta)], who } });
  const cardRow = async () => {
    const bot = await BotInstallationModel.findOne({ workspaceId: spaceId }).lean();
    await MessageModel.create({ chatId: planta, seq: 1, senderId: bot!.botUserId, clientKey: 'card-1', kind: 'text', body: '', card: { title: 'Clima', fields: [], blocks: [{ type: 'rows', rows: [{ label: 'Lurín', value: '24 °C', tone: 'neutral', command: '/clima lurin' }] }] } satisfies BotCard });
  };

  beforeEach(async () => {
    nikole = (await UserModel.create({ phone: '911222333', name: 'Nikole' }))._id;
    guestSpace = (await WorkspaceModel.create({ name: 'Globofast', ownerId: nikole, joinCode: 'GLOB-1234' }))._id;
    await WorkspaceMemberModel.create([
      { workspaceId: guestSpace, userId: nikole, phone: '911222333', role: 'owner', status: 'active' },
      { workspaceId: guestSpace, userId: ana, phone: '987654321', role: 'admin', status: 'active' },
      { workspaceId: guestSpace, userId: jose, phone: '902049935', role: 'member', status: 'active' },
    ]);
    // The owner space's memberships are the newest: whichever is read first must not decide the role.
    const ownerRows = await WorkspaceMemberModel.find({ workspaceId: spaceId }).lean();
    await WorkspaceMemberModel.deleteMany({ workspaceId: spaceId });
    await WorkspaceMemberModel.insertMany(ownerRows.map(({ _id, ...row }) => row));
    await SharedChannelModel.create({ chatId: planta, ownerWorkspaceId: spaceId, workspaceId: guestSpace, status: 'active', invitedBy: jose, acceptedBy: nikole });
    await ChatModel.updateOne({ _id: planta }, { $set: { 'channel.shared': true }, $push: { members: { userId: nikole, role: 'member' } } });
  });

  it('the owner of the guest space does not see nor run what is only for admins, typed or from a card\'s row', async () => {
    // Arrange
    await onHere({ kind: 'admins' });
    await cardRow();
    // Act
    const menu = await offered(asNikole, `?chat=${planta}`);
    const typed = await run(asNikole, planta);
    const row = await request(app).post(`/api/chats/${planta}/card-commands`).set(asNikole).send({ seq: 1, line: '/clima lurin' });
    // Assert
    expect(menu).toEqual([]);
    expect(typed.status).toBe(403);
    expect(row.status).toBe(403);
    expect(heard).toEqual([]);
  });

  it('in both spaces, the role in the owner space counts: an admin there keeps it, and one only of the guest space is a member', async () => {
    // Arrange
    await onHere({ kind: 'admins' });
    // Act, Assert: José is owner here and member there; Ana is member here and admin there.
    expect((await run(asJose, planta)).status).toBe(200);
    expect((await run(asAna, planta)).status).toBe(403);
    expect(await offered(asJose, `?chat=${planta}`)).toEqual(['/clima']);
    expect(await offered(asAna, `?chat=${planta}`)).toEqual([]);
  });

  it('a guest still uses what is for everyone, and not what names other people', async () => {
    await onHere({ kind: 'everyone' });
    expect((await run(asNikole, planta)).status).toBe(200);
    await onHere({ kind: 'people', userIds: [String(luis)] });
    expect((await run(asNikole, planta)).status).toBe(403);
  });

  it('a card\'s «Ver PDF» asks the same permission; a row the app opened to everyone still works for the guest (Cotizaciones, 16/12)', async () => {
    // Arrange: a button, a plain row and a row for anyone, as agentes posts them.
    await onHere({ kind: 'admins' });
    const bot = await BotInstallationModel.findOne({ workspaceId: spaceId }).lean();
    const card = {
      title: 'Cotización 101',
      fields: [],
      actions: [{ id: 'pdf', label: 'Ver PDF', style: 'primary', value: '', command: '/clima id:boton' }],
      blocks: [{ type: 'rows', rows: [{ label: 'Solo admins', value: '', tone: 'neutral', command: '/clima id:fila' }, { label: 'Para todos', value: '', tone: 'neutral', command: '/clima id:todos', anyone: true }] }],
    } satisfies BotCard;
    await MessageModel.create({ chatId: planta, seq: 2, senderId: bot!.botUserId, clientKey: 'card-2', kind: 'text', body: '', card });
    const tapped = async (as: Who, line: string) => (await request(app).post(`/api/chats/${planta}/card-commands`).set(as).send({ seq: 2, line })).status;
    // Act, Assert
    expect(await tapped(asNikole, '/clima id:boton')).toBe(403);
    expect(await tapped(asNikole, '/clima id:fila')).toBe(403);
    expect(await tapped(asAna, '/clima id:boton')).toBe(403);
    expect(await tapped(asNikole, '/clima id:todos')).toBe(200);
    expect(await tapped(asJose, '/clima id:boton')).toBe(200);
    // Opened to everyone, the guest's tap runs.
    await onHere({ kind: 'everyone' });
    expect(await tapped(asNikole, '/clima id:boton')).toBe(200);
  });

  describe('the menu asked from the guest\'s own space (lila-2, 16/12: «no hay comandos» in a channel that has them)', () => {
    const fromSpace = async (as: Who, space: Types.ObjectId, chatId: Types.ObjectId | string = planta) => {
      const reply = await request(app).get(`/api/workspaces/${space}/commands?chat=${chatId}`).set(as);
      return reply.status === 200 ? (reply.body.groups as { commands: { command: string }[]; shortcuts: { key: string }[] }[]).flatMap((group) => [...group.commands.map((entry) => `/${entry.command}`), ...group.shortcuts.map((entry) => entry.key)]) : reply.status;
    };

    it('offers what the owner space left on for everyone; what is only for admins stays out', async () => {
      await onHere({ kind: 'everyone' });
      expect(await fromSpace(asNikole, guestSpace)).toEqual(['/clima']);
      await onHere({ kind: 'admins' });
      expect(await fromSpace(asNikole, guestSpace)).toEqual([]);
    });

    it('in both spaces it is the same menu from either, with the owner space\'s role', async () => {
      await onHere({ kind: 'admins' });
      expect(await fromSpace(asJose, guestSpace)).toEqual(['/clima']);
      expect(await fromSpace(asJose, spaceId)).toEqual(['/clima']);
      expect(await fromSpace(asAna, guestSpace)).toEqual([]);
    });

    it('a plain member of the owner space who is an admin of the guest one sees and runs what a member may (the real case, 16/12)', async () => {
      // Arrange
      await BotAppModel.updateOne({ _id: appId }, { $set: { commands: [{ command: 'clima', description: 'Clima de hoy' }, { command: 'lila', description: 'Pregúntale a Lila' }] } });
      const on = { global: false, direct: false, channels: [String(planta)] };
      await enable({ 'command:lila': { ...on, who: { kind: 'everyone' } }, 'command:clima': { ...on, who: { kind: 'admins' } } });
      const ask = (as: Who) => request(app).post(`/api/chats/${planta}/commands`).set(as).send({ app_id: appId, command: 'lila', text: 'hola' });
      // Act, Assert: Ana is member here and admin there; José the other way round.
      expect(await fromSpace(asAna, guestSpace)).toEqual(['/lila']);
      expect((await ask(asAna)).status).toBe(200);
      expect((await run(asAna, planta)).status).toBe(403);
      expect(await fromSpace(asJose, guestSpace)).toEqual(['/clima', '/lila']);
      expect((await run(asJose, planta)).status).toBe(200);
    });

    it('a space without access, an ended share or a person out of the channel: empty', async () => {
      // Arrange
      await onHere({ kind: 'everyone' });
      const other = (await WorkspaceModel.create({ name: 'Otra', ownerId: nikole, joinCode: 'OTRA-1234' }))._id;
      await WorkspaceMemberModel.create({ workspaceId: other, userId: nikole, phone: '911222333', role: 'owner', status: 'active' });
      // Act, Assert
      expect(await fromSpace(asNikole, other)).toEqual([]);
      await ChatModel.updateOne({ _id: planta }, { $pull: { members: { userId: ana } } });
      expect(await fromSpace(asAna, guestSpace)).toEqual([]);
      await SharedChannelModel.deleteMany({});
      expect(await fromSpace(asNikole, guestSpace)).toEqual([]);
    });

    it('the technical visit is not offered to a guest: its screens only open in the owner space', async () => {
      await BotAppModel.updateOne({ _id: appId }, { $set: { shortcuts: [{ key: 'marcar_asistencia', name: 'Marcar asistencia' }, { key: 'visita_tecnica', name: 'Visita técnica' }] } });
      const on = { global: false, direct: false, channels: [String(planta)], who: { kind: 'everyone' } };
      await enable({ 'shortcut:marcar_asistencia': on, 'shortcut:visita_tecnica': on });
      expect(await fromSpace(asNikole, guestSpace)).toEqual(['marcar_asistencia']);
      expect(await fromSpace(asLuis, spaceId)).toEqual(['marcar_asistencia', 'visita_tecnica']);
    });
  });
});

describe('the plant\'s dispatches (agentes 16/12)', () => {
  const place = '?place=space';
  const start = (as: Who) => request(app).post(`/api/workspaces/${spaceId}/shortcuts`).set(as).send({ app_id: appId, shortcut: 'cola_de_despachos' });
  beforeEach(async () => {
    await BotAppModel.updateOne({ _id: appId }, { $set: { shortcuts: [{ key: 'cola_de_despachos', name: 'Despachos', audience: 'everyone' }] } });
    await BotInstallationModel.updateOne({ appId }, { $unset: { itemsV2: 1 } });
    forgetBots();
  });

  it('are born off also in an installation that was not migrated', async () => {
    expect([await offered(asJose, place), await offered(asAna, place)]).toEqual([[], []]);
    await start(asAna).expect(403);
  });

  it('on for everyone, a guest of the space still has no way in', async () => {
    await enable({ 'shortcut:cola_de_despachos': { global: true, who: { kind: 'everyone' } } });
    await WorkspaceMemberModel.updateOne({ userId: luis }, { $set: { role: 'guest' } });
    expect([await offered(asAna, place), await offered(asLuis, place)]).toEqual([['cola_de_despachos'], []]);
    await start(asLuis).expect(403);
    expect(heard).toHaveLength(0);
  });
});

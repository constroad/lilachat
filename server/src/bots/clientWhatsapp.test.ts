import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { whatsappRetryOf, WHATSAPP_OWN_LINE_NAME, type CommandOutcome, type FormRunDeps } from '@lilachat/shared';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';
import { ClientChannelModel } from './botClients.js';
import { ClientWhatsappEntryModel, configureClientWhatsapp, tellGroupReaders, WHATSAPP_FILES_TOOL, WHATSAPP_TEXT_TOOL } from './clientWhatsapp.js';

/** José 23/12: the client's WhatsApp group from its channel — the banner's Sí/No and the «WhatsApp» tab, admins only. */
let mongo: MongoMemoryServer;
let jose: Types.ObjectId;
let ana: Types.ObjectId;
let outsider: Types.ObjectId;
let spaceId: Types.ObjectId;
let chatId: Types.ObjectId;
let calls: { tool: string; serviceId: string; context: Record<string, unknown> }[] = [];
let emitted: { event: string; frame: Record<string, unknown> }[] = [];
let refusal: string | null = null;
/** Which call Portal refuses (1 = the first); null refuses all of them. */
let refusedCall: number | null = null;
const NOW = new Date('2026-12-23T15:00:00.000Z');
const GROUP = { id: '120363000000000001@g.us', name: 'Recapeo · Constroad' };
const OWN = { id: '120363000000000002@g.us', name: 'Aucallama · cliente' };
const app = buildApp();
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' })}` });
const base = () => `/api/workspaces/${spaceId}/clients/cli-cvs/whatsapp`;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Until every batch has its result: the files go one by one after the answer. */
async function settle(): Promise<void> {
  await pause(30);
  for (let tries = 0; tries < 100 && (await ClientWhatsappEntryModel.exists({ status: 'sending' })); tries += 1) await pause(20);
  await pause(20);
}

function fakeRunner(_asked: unknown, where: { serviceId: string }, tool: string, context: Record<string, unknown>): FormRunDeps {
  calls.push({ tool, serviceId: where.serviceId, context });
  const outcome: CommandOutcome = refusal && (refusedCall === null || refusedCall === calls.length)
    ? { commandId: 'c1', appId: 'a', appName: 'Portal', outcome: 'failed', message: refusal }
    : { commandId: 'c1', appId: 'a', appName: 'Portal', outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Enviado' } };
  return { open: async () => ({ ok: true, data: { ...outcome, outcome: 'form' } }), submit: async () => ({ ok: true, outcome }), notice: async () => null };
}

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_client_whatsapp_test'));
  configureClientWhatsapp({ runner: fakeRunner as never, emit: (_members, event, frame) => emitted.push({ event, frame: frame as never }), now: () => NOW, fileUrl: (id) => `https://obrix.example.com/api/bots/files/${id}` });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  calls = [];
  emitted = [];
  refusal = null;
  refusedCall = null;
  await Promise.all([UserModel, ChatModel, MessageModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, ClientChannelModel, ClientWhatsappEntryModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  [jose, ana, outsider] = (await UserModel.create([{ phone: '51902049935', name: 'José' }, { phone: '51922222222', name: 'Ana' }, { phone: '51911111111', name: 'Otro' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId, Types.ObjectId];
  spaceId = (await WorkspaceModel.create({ name: 'Test', ownerId: jose, joinCode: 'TEST-7K3P' }))._id;
  await WorkspaceMemberModel.create([
    { workspaceId: spaceId, userId: jose, phone: '51902049935', role: 'owner', status: 'active' },
    { workspaceId: spaceId, userId: ana, phone: '51922222222', role: 'member', status: 'active' },
    { workspaceId: spaceId, userId: outsider, phone: '51911111111', role: 'member', status: 'active' },
  ]);
  const appDoc = await BotAppModel.create({ clientId: 'lca_portal', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://agentes.example.com/cb'], webhookUrl: 'https://agentes.example.com/hook' });
  const installation = await BotInstallationModel.create({ appId: appDoc._id, workspaceId: spaceId, botUserId: new Types.ObjectId(), tokenHash: 'h1', signingSecret: 'secret', installedBy: jose });
  const botUser = (await UserModel.create({ phone: 'bot-portal', name: 'Portal', app: { appId: appDoc._id, installationId: installation._id, workspaceId: spaceId } }))._id;
  chatId = (await ChatModel.create({ kind: 'group', name: 'constructora-via-sur', workspaceId: spaceId, channel: { visibility: 'private' }, members: [{ userId: botUser, role: 'member' }, { userId: jose, role: 'admin' }, { userId: ana, role: 'member' }], lastSeq: 5 }))._id;
  await ClientChannelModel.create({
    workspaceId: spaceId, appId: appDoc._id, clientId: 'cli-cvs', chatId, name: 'Constructora Vía Sur', whatsappGroup: GROUP,
    services: [{ id: 'srv-318', name: 'Recapeo', status: 'in_progress' }, { id: 'srv-320', name: 'Aucallama', status: 'pending', whatsappGroup: OWN }],
  });
  const recent = new Date(NOW.getTime() - 10 * 60_000);
  await MessageModel.create([
    { chatId, seq: 1, senderId: jose, clientKey: 'k1', kind: 'image', media: { mediaId: 'i1', url: '/media/c/1.jpg', mime: 'image/jpeg', fileName: 'obra.jpg' }, at: recent },
    { chatId, seq: 2, senderId: ana, clientKey: 'k2', kind: 'video', media: { mediaId: 'v1', url: '/media/c/2.mp4', mime: 'video/mp4' }, at: recent },
    { chatId, seq: 3, senderId: jose, clientKey: 'k3', kind: 'text', body: 'hola', at: recent },
    { chatId, seq: 4, senderId: botUser, clientKey: 'k4', kind: 'image', media: { mediaId: 'b1', url: '/media/c/b.jpg', mime: 'image/jpeg' }, at: recent },
    { chatId, seq: 5, senderId: jose, clientKey: 'k5', kind: 'image', media: { mediaId: 'i0', url: '/media/c/0.jpg', mime: 'image/jpeg' }, at: new Date(NOW.getTime() - 13 * 3_600_000) },
  ]);
});

describe('GET whatsapp', () => {
  it('an admin gets the groups, the default and the banner of the photos and videos people sent', async () => {
    const reply = await request(app).get(base()).set(auth(jose));
    expect(reply.status).toBe(200);
    expect(reply.body.choices.map((one: { key: string; serviceId?: string; label: string }) => [one.label, one.serviceId ?? null])).toEqual([['Aucallama', 'srv-320'], ['Grupo del cliente', null]]);
    expect(reply.body.default_key).toBe(GROUP.id);
    expect(reply.body.can_write).toBe(true);
    expect(reply.body.offer).toEqual({ seqs: [1, 2], photos: 1, videos: 1, files: 0 });
    expect(reply.body.pending).toBeNull();
    expect(reply.body.marks).toEqual([]);
    expect(reply.body.log).toEqual([]);
  });
  it('brings the thumbnails of what waits and of what went, so the tab draws them when the chat has not loaded them (José 24/12)', async () => {
    const week = new Date(NOW.getTime() - 3 * 24 * 3_600_000);
    await MessageModel.create({ chatId, seq: 6, senderId: jose, clientKey: 'k6', kind: 'image', media: { mediaId: 'i6', url: '/media/c/6.jpg', thumbUrl: '/media/c/6-t.jpg', mime: 'image/jpeg' }, at: week, whatsappForward: { status: 'later', by: String(jose), at: week.toISOString() } });
    await ClientWhatsappEntryModel.create({ workspaceId: spaceId, clientId: 'cli-cvs', kind: 'files', files: [{ seq: 2, kind: 'video' }], groupKey: GROUP.id, groupName: GROUP.name, byId: jose, byName: 'José', status: 'sent', at: NOW });
    const reply = await request(app).get(base()).set(auth(jose));
    expect(reply.body.pending.seqs).toEqual([6]);
    const thumbs = reply.body.thumbs as { seq: number; kind: string; clientKey: string; media: { thumbUrl?: string; url?: string; mime: string; mediaId: string } }[];
    expect(thumbs.map((one) => one.seq)).toEqual([2, 6]);
    expect(thumbs[1]).toMatchObject({ kind: 'image', clientKey: 'k6', media: { mediaId: 'i6', mime: 'image/jpeg' } });
    // The same absolute addresses the chat's page gives, never the stored relative ones.
    expect(thumbs[1]!.media.thumbUrl).toMatch(/^https?:\/\/.+\/media\/c\/6-t\.jpg$/);
    expect(thumbs[0]!.media.url).toMatch(/^https?:\/\/.+\/media\/c\/2\.mp4$/);
  });
  it('only an admin: a member of the channel gets 403, someone outside it 404', async () => {
    expect((await request(app).get(base()).set(auth(ana))).status).toBe(403);
    expect((await request(app).get(base()).set(auth(outsider))).status).toBe(404);
  });
});

describe('the group read in the tab (José 24/12: «muéstralo solo para admins»)', () => {
  /** The group's mirror that agentes keeps: in another space, of the same owner or of someone else. */
  async function mirror(ownerId: Types.ObjectId, waId: string, said: { body?: string; name?: string; phone?: string; kind?: 'text' | 'image'; minutesAgo: number }[]) {
    const space = (await WorkspaceModel.create({ name: 'Dali', ownerId, joinCode: `D-${new Types.ObjectId()}` }))._id;
    const mirrorChat = (await ChatModel.create({ kind: 'group', name: 'Espejo', workspaceId: space, channel: { visibility: 'private' }, whatsappId: waId, members: [], lastSeq: said.length }))._id;
    await MessageModel.create(said.map((one, index) => ({ chatId: mirrorChat, seq: index + 1, senderId: new Types.ObjectId(), clientKey: `m${String(mirrorChat)}-${index}`, kind: one.kind ?? 'text', ...(one.body ? { body: one.body } : {}), ...(one.kind === 'image' ? { media: { mediaId: 'g1', url: '/media/g/1.jpg', thumbUrl: '/media/g/1-t.jpg', mime: 'image/jpeg' } } : {}), ...(one.name ? { prospect: { name: one.name, ...(one.phone ? { phone: one.phone } : {}) } } : {}), at: new Date(NOW.getTime() - one.minutesAgo * 60_000) })));
    return space;
  }

  it('an admin reads what the client group wrote, with who wrote it and its photo; never another owner\'s copy', async () => {
    await mirror(jose, GROUP.id, [{ body: 'Llegó el volquete', name: 'Ing. Pérez', phone: '51911222333', minutesAgo: 30 }, { kind: 'image', name: 'Ing. Pérez', phone: '51911222333', minutesAgo: 20 }, { body: 'Gracias', name: 'Rosa', minutesAgo: 10 }]);
    await mirror(outsider, GROUP.id, [{ body: 'de otro dueño', name: 'Intruso', minutesAgo: 5 }]);
    const reply = await request(app).get(base()).set(auth(jose));
    const group = reply.body.group as { messages: { text?: string; author: string | null; kind: string; group: string; media?: { thumbUrl?: string } }[]; people: { name: string }[] };
    expect(group.messages.map((one) => one.text ?? one.kind)).toEqual(['Llegó el volquete', 'image', 'Gracias']);
    expect(group.messages.map((one) => one.author)).toEqual(['Ing. Pérez', 'Ing. Pérez', 'Rosa']);
    expect(group.messages.every((one) => one.group === GROUP.name)).toBe(true);
    expect(group.messages[1]!.media?.thumbUrl).toMatch(/^https?:\/\/.+\/media\/g\/1-t\.jpg$/);
    expect(group.people).toEqual([{ name: 'Rosa' }, { name: 'Ing. Pérez', phone: '51911222333' }]);
    expect(JSON.stringify(reply.body)).not.toContain('Intruso');
    expect((await request(app).get(base()).set(auth(ana))).status).toBe(403);
  });

  it('a photo a person of Obrix wrote into the mirror is theirs, not «Alguien del grupo» (José 24/12, OBRA AUCALLAMA)', async () => {
    const space = await mirror(jose, GROUP.id, [{ body: 'del cliente', name: 'Ing. Pérez', minutesAgo: 20 }]);
    const mirrorChat = (await ChatModel.findOne({ workspaceId: space }).lean())!._id;
    await MessageModel.create({ chatId: mirrorChat, seq: 9, senderId: jose, clientKey: 'own-1', kind: 'image', media: { mediaId: 'o1', url: '/media/g/o.jpg', mime: 'image/jpeg' }, at: new Date(NOW.getTime() - 5 * 60_000) });
    const reply = await request(app).get(base()).set(auth(jose));
    expect(reply.body.group.messages.map((one: { author: string | null }) => one.author)).toEqual(['Ing. Pérez', 'José']);
  });

  it('the echo of what Obrix sent merges into its line; what the line wrote from its phone shows once (José 26/12)', async () => {
    // Arrange: a bot photo went from Obrix (Portal answered late: failed), a text too; the mirror got both back from the
    // line itself, plus a text the line wrote from its phone and a client's message.
    await ClientWhatsappEntryModel.create({ workspaceId: spaceId, clientId: 'cli-cvs', kind: 'files', text: 'Base suelta en el poste 4', files: [{ seq: 3, kind: 'image', file: 0 }], groupKey: GROUP.id, groupName: GROUP.name, byId: jose, byName: 'José', status: 'failed', message: 'No se pudo enviar al grupo.', at: new Date(NOW.getTime() - 6 * 60_000) });
    await ClientWhatsappEntryModel.create({ workspaceId: spaceId, clientId: 'cli-cvs', kind: 'text', text: 'Mañana compartimos los informes', files: [], groupKey: GROUP.id, groupName: GROUP.name, byId: jose, byName: 'José', status: 'sent', at: new Date(NOW.getTime() - 4 * 60_000) });
    await mirror(jose, GROUP.id, [
      { kind: 'image', body: 'Base suelta en el poste 4', name: WHATSAPP_OWN_LINE_NAME, minutesAgo: 5.9 },
      { body: 'Mañana compartimos los informes', name: WHATSAPP_OWN_LINE_NAME, minutesAgo: 3.9 },
      { body: 'Ok, gracias', name: 'Ing. Pérez', phone: '51911222333', minutesAgo: 3 },
      { body: 'Les escribo desde el celular', name: WHATSAPP_OWN_LINE_NAME, minutesAgo: 2 },
    ]);
    // Act
    const reply = await request(app).get(base()).set(auth(jose));
    // Assert
    const group = reply.body.group as { messages: { text?: string; own?: boolean; groupKey?: string }[]; people: { name: string }[] };
    expect(group.messages.map((one) => one.text)).toEqual(['Ok, gracias', 'Les escribo desde el celular']);
    expect(group.messages.map((one) => one.own ?? false)).toEqual([false, true]);
    expect(group.messages.every((one) => one.groupKey === GROUP.id)).toBe(true);
    const log = reply.body.log as { kind: string; status: string; message?: string }[];
    expect(log.map((one) => [one.kind, one.status, one.message ?? null])).toEqual([['files', 'sent', null], ['text', 'sent', null]]);
    expect(group.people.map((one) => one.name)).toEqual([WHATSAPP_OWN_LINE_NAME, 'Ing. Pérez']);
  });

  it('without a mirror of its groups there is no group to read', async () => {
    await mirror(jose, '120363999999999999@g.us', [{ body: 'otro grupo', name: 'X', minutesAgo: 1 }]);
    expect((await request(app).get(base()).set(auth(jose))).body.group).toBeNull();
  });

  it('a message landing in the mirror tells the client channel to read again', async () => {
    const space = await mirror(jose, OWN.id, []);
    await tellGroupReaders(space, OWN.id);
    expect(emitted).toEqual([{ event: 'client.whatsapp', frame: { chatId: String(chatId), clientId: 'cli-cvs' } }]);
    emitted = [];
    const foreign = await mirror(outsider, OWN.id, []);
    await tellGroupReaders(foreign, OWN.id);
    expect(emitted).toEqual([]);
  });
});

describe('POST whatsapp/forward', () => {
  it('«Sí» sends them with the client group through Portal, and the banner goes', async () => {
    const reply = await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1, 2], answer: 'send', groupKey: GROUP.id, message: 'Avance del tramo 2' });
    expect(reply.status).toBe(202);
    await settle();
    expect(calls).toHaveLength(2);
    expect(calls[0]!.tool).toBe(WHATSAPP_FILES_TOOL);
    expect(calls[0]!.serviceId).toBe('srv-318');
    expect(calls[0]!.context).not.toHaveProperty('clienteId');
    expect(calls[0]!.context).toMatchObject({ mensaje: 'Avance del tramo 2', archivos: [{ url: expect.stringContaining('https://obrix.example.com/api/bots/files/'), tipo: 'foto', nombre: 'obra.jpg' }] });
    expect(calls[1]!.context).toMatchObject({ archivos: [{ url: expect.any(String), tipo: 'video' }] });
    expect(calls[1]!.context).not.toHaveProperty('mensaje');
    expect(calls[0]!.context.album).toEqual({ id: expect.stringMatching(/^[0-9a-f]{24}$/), fotos: 1, videos: 1 });
    expect(calls[1]!.context.album).toEqual(calls[0]!.context.album);
    const marks = (await MessageModel.find({ chatId, seq: { $in: [1, 2] } }).sort({ seq: 1 }).lean()).map((one) => (one as { whatsappForward?: { status: string; group?: string } }).whatsappForward);
    expect(marks).toEqual([expect.objectContaining({ status: 'sent', group: GROUP.name }), expect.objectContaining({ status: 'sent' })]);
    expect((await request(app).get(base()).set(auth(jose))).body.offer).toBeNull();
    const log = (await request(app).get(base()).set(auth(jose))).body.log;
    expect(log).toEqual([expect.objectContaining({ kind: 'files', text: 'Avance del tramo 2', status: 'sent', group: GROUP.name, by: 'José', files: [{ seq: 1, kind: 'image' }, { seq: 2, kind: 'video' }] })]);
    expect(emitted.map((one) => one.event)).toContain('client.whatsapp');
  });
  it('a second «send» of the same photos is refused: nothing goes twice (TEST 23/12, the tab listed one photo twice)', async () => {
    const send = () => request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1], answer: 'send', groupKey: GROUP.id });
    const [first, second] = await Promise.all([send(), send()]);
    expect([first.status, second.status].sort()).toEqual([202, 409]);
    await settle();
    expect(calls).toHaveLength(1);
    expect((await send()).status).toBe(409);
    expect(calls).toHaveLength(1);
  });
  it('one that does not go keeps its own reason, the caption moves to the next, and the retry repeats only that one', async () => {
    refusal = 'Pesa más de 10 MB.';
    refusedCall = 1;
    const send = (seqs: number[]) => request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs, answer: 'send', groupKey: GROUP.id, message: 'Avance' });
    await send([1, 2]);
    await settle();
    expect(calls[1]!.context).toMatchObject({ mensaje: 'Avance' });
    const after = (await request(app).get(base()).set(auth(jose))).body;
    expect(after.marks).toEqual([expect.objectContaining({ seq: 1, status: 'failed' }), expect.objectContaining({ seq: 2, status: 'sent' })]);
    expect(after.log).toEqual([expect.objectContaining({ status: 'failed', message: 'Salieron 1 de 2. Pesa más de 10 MB.' })]);
    expect((await send([1, 2])).status).toBe(409);
    expect((await send([1])).status).toBe(202);
    await settle();
    expect(calls).toHaveLength(3);
  });
  it('a send cut by a restart does not block the photo for good', async () => {
    const sendingSince = (minutes: number) => MessageModel.updateOne({ chatId, seq: 1 }, { $set: { whatsappForward: { status: 'sending', by: String(jose), at: new Date(NOW.getTime() - minutes * 60_000).toISOString() } } });
    const send = () => request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1], answer: 'send', groupKey: GROUP.id });
    await sendingSince(2);
    expect((await send()).status).toBe(409);
    await sendingSince(11);
    expect((await send()).status).toBe(202);
    await settle();
  });
  describe('PDF and other files (José 23/12)', () => {
    const PDF = { mediaId: 'd1', url: '/media/c/1.pdf', mime: 'application/pdf', fileName: 'Valorización 3.pdf' };
    const post = (seqs: number[], message?: string) => request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs, answer: 'send', groupKey: GROUP.id, ...(message ? { message } : {}) });
    beforeEach(async () => {
      const recent = new Date(NOW.getTime() - 5 * 60_000);
      await MessageModel.create([
        { chatId, seq: 6, senderId: jose, clientKey: 'k6', kind: 'file', media: PDF, at: recent },
        { chatId, seq: 7, senderId: jose, clientKey: 'k7', kind: 'image', media: { mediaId: 'i7', url: '/media/c/7.jpg', mime: 'image/jpeg' }, at: recent },
        { chatId, seq: 8, senderId: jose, clientKey: 'k8', kind: 'file', media: { mediaId: 'h1', url: '/media/c/a.html', mime: 'text/html', fileName: 'a.html' }, at: recent },
      ]);
    });
    it('a PDF goes as a file with its name and its message, and keeps its mark and its line in the tab', async () => {
      expect((await post([6], 'La valorización')).status).toBe(202);
      await settle();
      expect(calls).toHaveLength(1);
      expect(calls[0]!.context).toEqual({ archivos: [{ url: expect.stringContaining('/api/bots/files/'), tipo: 'archivo', nombre: 'Valorización 3.pdf' }], mensaje: 'La valorización' });
      const after = (await request(app).get(base()).set(auth(jose))).body;
      expect(after.marks).toEqual([{ seq: 6, status: 'sent', group: GROUP.name }]);
      expect(after.log).toEqual([expect.objectContaining({ status: 'sent', files: [{ seq: 6, kind: 'file' }] })]);
    });
    it('with photos: only the photos name the album, and it does not count the file', async () => {
      await post([1, 6, 7]);
      await settle();
      expect(calls.map((one) => (one.context.archivos as { tipo: string }[])[0]!.tipo)).toEqual(['foto', 'archivo', 'foto']);
      expect(calls[0]!.context.album).toEqual({ id: expect.any(String), fotos: 2, videos: 0 });
      expect(calls[2]!.context.album).toEqual(calls[0]!.context.album);
      expect(calls[1]!.context).not.toHaveProperty('album');
    });
    it('one photo with a file has no album; a file without a name still has one', async () => {
      await MessageModel.updateOne({ chatId, seq: 6 }, { $unset: { 'media.fileName': 1 } });
      await post([6, 7]);
      await settle();
      expect(calls.some((one) => 'album' in one.context)).toBe(false);
      expect((calls[0]!.context.archivos as { nombre: string }[])[0]!.nombre).toBe('archivo.pdf');
    });
    it('a page never goes, and nothing of that send does', async () => {
      expect((await post([6, 8])).status).toBe(400);
      expect(calls).toEqual([]);
    });
  });
  it('a service with its own group sends with that service', async () => {
    await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1], answer: 'send', groupKey: OWN.id, serviceId: 'srv-320' });
    await settle();
    expect(calls[0]!.serviceId).toBe('srv-320');
    expect(calls[0]!.context).not.toHaveProperty('album');
  });
  it('«Ahora no» leaves them waiting: no banner, a pending list and a chip each; later they still go', async () => {
    expect((await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1, 2], answer: 'later' })).status).toBe(200);
    const after = (await request(app).get(base()).set(auth(jose))).body;
    expect(after).toMatchObject({ offer: null, pending: { seqs: [1, 2], photos: 1, videos: 1, files: 0 }, marks: [{ seq: 1, status: 'later' }, { seq: 2, status: 'later' }] });
    expect((await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1], answer: 'send', groupKey: GROUP.id })).status).toBe(202);
    await settle();
    const sent = (await request(app).get(base()).set(auth(jose))).body;
    expect(sent.marks).toEqual([{ seq: 1, status: 'sent', group: GROUP.name }, { seq: 2, status: 'later' }]);
    expect((await request(app).get(base()).set(auth(jose))).body.pending).toEqual({ seqs: [2], photos: 0, videos: 1, files: 0 });
  });
  it('«No» marks them and asks nothing of Portal', async () => {
    const reply = await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1, 2], answer: 'skip' });
    expect(reply.status).toBe(200);
    expect(calls).toEqual([]);
    expect((await request(app).get(base()).set(auth(jose))).body.offer).toBeNull();
  });
  it('a refusal of Portal leaves them failed and the banner says so', async () => {
    refusal = 'El cliente no tiene grupo de WhatsApp.';
    await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1, 2], answer: 'send', groupKey: GROUP.id });
    await settle();
    expect((await request(app).get(base()).set(auth(jose))).body.offer).toEqual({ seqs: [1, 2], photos: 1, videos: 1, files: 0, failed: 'El cliente no tiene grupo de WhatsApp.' });
  });
  it('only an admin; never a text, a bot photo, an unknown group or another chat', async () => {
    expect((await request(app).post(`${base()}/forward`).set(auth(ana)).send({ seqs: [1], answer: 'skip' })).status).toBe(403);
    expect((await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [3], answer: 'skip' })).status).toBe(400);
    expect((await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [4], answer: 'skip' })).status).toBe(400);
    expect((await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1], answer: 'send', groupKey: '999@g.us' })).status).toBe(400);
    expect(calls).toEqual([]);
  });
});

describe('a bot photo or video, one at a time (José 25/12: «enviar a WhatsApp con mensaje para editar por foto»)', () => {
  const PHOTO = { url: 'https://lila.constroad.com/files/c/drive/foto-1.jpg', thumbUrl: 'https://lila.constroad.com/files/c/drive/foto-1-t.jpg', mime: 'image/jpeg', name: 'foto-1.jpg' };
  const VIDEO = { url: 'https://lila.constroad.com/files/c/drive/video-2.mp4', thumbUrl: 'https://lila.constroad.com/files/c/drive/video-2.jpg', mime: 'video/mp4', name: 'video-2.mp4' };
  const card = { kicker: 'OBSERVACIÓN', title: 'Fisura en la losa', fields: [{ label: 'Ubicación', value: 'Eje 3' }] };
  const sendFile = (file: number, message?: string, as = jose) => request(app).post(`${base()}/forward`).set(auth(as)).send({ seqs: [9], answer: 'send', groupKey: GROUP.id, file, ...(message ? { message } : {}) });

  beforeEach(async () => {
    const bot = await UserModel.findOne({ phone: 'bot-portal' }).lean();
    await MessageModel.create({ chatId, seq: 9, senderId: bot!._id, clientKey: 'k9', kind: 'text', body: 'OBSERVACIÓN', card, files: [PHOTO, VIDEO], at: NOW });
  });

  it('the photo goes from its own address with the message the admin edited, and the tab lists it with its picture', async () => {
    // Act
    const reply = await sendFile(0, 'Fisura en la losa\nUbicación: Eje 3, lado norte');
    await settle();
    // Assert
    expect(reply.status).toBe(202);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.context).toEqual({ archivos: [{ url: PHOTO.url, tipo: 'foto', nombre: 'foto-1.jpg' }], mensaje: 'Fisura en la losa\nUbicación: Eje 3, lado norte' });
    const log = (await request(app).get(base()).set(auth(jose))).body.log;
    expect(log).toEqual([expect.objectContaining({ kind: 'files', status: 'sent', files: [{ seq: 9, kind: 'image', file: 0, thumbUrl: PHOTO.thumbUrl }] })]);
  });

  it('each photo goes once, and another photo of the same observation still goes', async () => {
    // Act
    const [first, second] = await Promise.all([sendFile(0), sendFile(0)]);
    await settle();
    const video = await sendFile(1);
    await settle();
    // Assert
    expect([first.status, second.status].sort()).toEqual([202, 409]);
    expect((await sendFile(0)).status).toBe(409);
    expect(video.status).toBe(202);
    expect(calls.map((one) => (one.context.archivos as { tipo: string }[])[0]!.tipo)).toEqual(['foto', 'video']);
  });

  it('a refusal of Portal leaves that photo to send again', async () => {
    // Arrange
    refusal = 'No se pudo enviar.';
    // Act
    await sendFile(0);
    await settle();
    refusal = null;
    const again = await sendFile(0);
    await settle();
    // Assert
    expect(again.status).toBe(202);
    expect(calls).toHaveLength(2);
  });

  it('«Enviar de nuevo» of the tab resends the failed place with its message to the same group, once (José 25/12, seq 431)', async () => {
    // Arrange
    refusal = 'No se pudo enviar.';
    await sendFile(1, 'Material suelto');
    await settle();
    refusal = null;
    const failedView = (await request(app).get(base()).set(auth(jose))).body;
    // Act
    const retry = whatsappRetryOf(failedView.log[0], failedView);
    const again = await request(app).post(`${base()}/forward`).set(auth(jose)).send(retry?.kind === 'post' ? retry.body : {});
    await settle();
    const after = (await request(app).get(base()).set(auth(jose))).body;
    // Assert
    expect(failedView.log[0]).toMatchObject({ status: 'failed', groupKey: GROUP.id, files: [{ seq: 9, file: 1 }] });
    expect(retry).toEqual({ kind: 'post', body: { seqs: [9], answer: 'send', groupKey: GROUP.id, message: 'Material suelto', file: 1 } });
    expect(again.status).toBe(202);
    expect(calls[1]!.context).toEqual({ archivos: [{ url: VIDEO.url, tipo: 'video', nombre: 'video-2.mp4' }], mensaje: 'Material suelto' });
    // The clock is fixed: both lines share their time, so they are found by status.
    // José 26/12: the failed line reads as sent once its place went, with no refusal nor «Enviar de nuevo».
    expect(after.log.map((one: { status: string }) => one.status)).toEqual(['sent', 'sent']);
    expect(after.log.map((one: unknown) => whatsappRetryOf(one as never, after))).toEqual([null, null]);
  });

  it('a thread reply\'s video goes, as José\'s «Material suelto» under «Registro de observaciones» (25/12)', async () => {
    // Arrange
    const bot = await UserModel.findOne({ phone: 'bot-portal' }).lean();
    await MessageModel.create({ chatId, seq: 10, senderId: bot!._id, clientKey: 'k10', kind: 'text', body: 'OBSERVACIÓN', card: { ...card, title: 'Material suelto' }, hiloDe: 9, files: [VIDEO], at: NOW });
    // Act
    const reply = await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [10], answer: 'send', groupKey: GROUP.id, file: 0, message: 'Material suelto' });
    await settle();
    // Assert
    expect(reply.status).toBe(202);
    expect(calls[0]!.context).toEqual({ archivos: [{ url: VIDEO.url, tipo: 'video', nombre: 'video-2.mp4' }], mensaje: 'Material suelto' });
  });

  it('only an admin, only a bot message, only a photo or video that is there', async () => {
    // Act
    const member = await sendFile(0, undefined, ana);
    const missing = await sendFile(2);
    const person = await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs: [1], answer: 'send', groupKey: GROUP.id, file: 0 });
    // Assert
    expect(member.status).toBe(403);
    expect(missing.status).toBe(400);
    expect(person.status).toBe(400);
    expect(calls).toEqual([]);
  });
});

describe('refusals of POST whatsapp/forward are logged (José 25/12: a send died with no trace)', () => {
  let lines: string[] = [];
  const original = console.warn;
  beforeEach(() => {
    lines = [];
    console.warn = (...parts: unknown[]) => void lines.push(parts.map(String).join(' '));
  });
  afterAll(() => {
    console.warn = original;
  });
  const forward = (body: Record<string, unknown>, as = jose) => request(app).post(`${base()}/forward`).set(auth(as)).send(body);

  it('each refusal says its status and code, with the client and the seqs, never the message nor the group', async () => {
    // Act
    await forward({ seqs: [1], answer: 'send' });
    await forward({ seqs: [1], answer: 'send', groupKey: GROUP.id }, ana);
    await forward({ seqs: [3], answer: 'send', groupKey: GROUP.id, message: 'texto privado' });
    await forward({ seqs: [1], answer: 'send', groupKey: '999@g.us' });
    // Assert
    expect(lines).toEqual([
      '[client-whatsapp] forward refused: 400 invalid_request client=cli-cvs seqs=1',
      '[client-whatsapp] forward refused: 403 forbidden client=cli-cvs seqs=1',
      '[client-whatsapp] forward refused: 400 not_forwardable client=cli-cvs seqs=3',
      '[client-whatsapp] forward refused: 400 unknown_group client=cli-cvs seqs=1',
    ]);
  });

  it('a bot file names its place; an accepted send logs nothing', async () => {
    // Arrange
    const bot = await UserModel.findOne({ phone: 'bot-portal' }).lean();
    await MessageModel.create({ chatId, seq: 9, senderId: bot!._id, clientKey: 'k9', kind: 'text', files: [{ url: 'https://lila.constroad.com/f/v.mp4', mime: 'video/mp4' }], at: NOW });
    // Act
    await forward({ seqs: [9], answer: 'send', groupKey: GROUP.id, file: 3 });
    const accepted = await forward({ seqs: [9], answer: 'send', groupKey: GROUP.id, file: 0 });
    await settle();
    // Assert
    expect(accepted.status).toBe(202);
    expect(lines).toEqual(['[client-whatsapp] forward refused: 400 not_forwardable client=cli-cvs seqs=9 file=3']);
  });
});

describe('files sent from the tab composer (José 24/12: «en el tab de WhatsApp no podemos enviar adjuntos»)', () => {
  const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4e00000000049454e44ae426082', 'hex');
  const uploads = buildApp({ mediaUploader: { async upload(params) { return { ok: true, media: { url: `/files/${params.fileName}`, storageName: `st-${params.fileName}`, sizeBytes: params.bytes.length } }; } } });
  const upload = (userId: Types.ObjectId, key: string, fields: Record<string, string>) => {
    const sent = request(uploads).post('/api/media').set(auth(userId)).field('chatId', String(chatId)).field('clientKey', key);
    for (const [name, value] of Object.entries(fields)) sent.field(name, value);
    return sent.attach('file', PNG, { filename: `${key}.png`, contentType: 'image/png' });
  };
  const batch = (total: number, extra: Record<string, string> = {}) => ({ waGroupKey: OWN.id, waServiceId: 'srv-320', waBatch: 'almx12abc', waTotal: String(total), albumId: 'almx12abc', ...extra });

  it('the batch goes to the group once its last file is up: one album, each file with its own caption, and the tab lists it', async () => {
    await upload(jose, 'u1', batch(2, { caption: 'Avance km 3' })).expect(201);
    expect(calls).toEqual([]);
    await upload(jose, 'u2', batch(2, { caption: 'Tramo 2' })).expect(201);
    await settle();
    expect(calls.map((one) => [one.tool, one.serviceId, one.context.mensaje ?? null])).toEqual([[WHATSAPP_FILES_TOOL, 'srv-320', 'Avance km 3'], [WHATSAPP_FILES_TOOL, 'srv-320', 'Tramo 2']]);
    expect(calls[0]!.context.album).toEqual({ id: expect.any(String), fotos: 2, videos: 0 });
    const sent = await MessageModel.find({ chatId, clientKey: { $in: ['u1', 'u2'] } }).sort({ seq: 1 }).lean();
    expect(sent.map((one) => one.whatsappForward?.status)).toEqual(['sent', 'sent']);
    const log = (await request(app).get(base()).set(auth(jose))).body.log;
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ kind: 'files', text: 'Avance km 3\nTramo 2', group: OWN.name, status: 'sent', files: sent.map((one) => ({ seq: one.seq, kind: 'image' })) });
  });

  it('a retried upload never sends twice', async () => {
    await upload(jose, 'u1', batch(1)).expect(201);
    await settle();
    await upload(jose, 'u1', batch(1)).expect(200);
    await settle();
    expect(calls).toHaveLength(1);
  });

  it('a member who is not an admin only posts in the chat: nothing goes to the group', async () => {
    await upload(ana, 'a1', batch(1)).expect(201);
    await settle();
    expect(calls).toEqual([]);
    expect(await ClientWhatsappEntryModel.countDocuments()).toBe(0);
  });

  it('«Enviar de nuevo» of a failed composer send goes with its caption, and the failed line then reads as sent (José 26/12, OBRA AUCALLAMA)', async () => {
    // Arrange: Portal refuses the first send of a video with its caption
    refusal = 'No se pudo enviar al grupo de WhatsApp. Prueba otra vez.';
    refusedCall = 1;
    await upload(jose, 'u1', batch(1, { caption: 'Hoy enviaremos una unidad más 🚨' })).expect(201);
    await settle();
    const failedView = (await request(app).get(base()).set(auth(jose))).body;
    const [failedLine] = failedView.log;
    expect(failedLine).toMatchObject({ status: 'failed', text: 'Hoy enviaremos una unidad más 🚨' });
    // Act: the sheet's retry is what the tab's rule says, sent as the sheet sends it
    const retry = whatsappRetryOf(failedLine, failedView);
    expect(retry).toMatchObject({ kind: 'sheet', message: 'Hoy enviaremos una unidad más 🚨' });
    const seqs = retry?.kind === 'sheet' ? retry.seqs : [];
    const message = retry?.kind === 'sheet' ? retry.message : undefined;
    expect((await request(app).post(`${base()}/forward`).set(auth(jose)).send({ seqs, answer: 'send', groupKey: OWN.id, serviceId: 'srv-320', message })).status).toBe(202);
    await settle();
    // Assert: the caption went with the file, and no line stays failed
    expect(calls[1]!.context).toMatchObject({ mensaje: 'Hoy enviaremos una unidad más 🚨' });
    const after = (await request(app).get(base()).set(auth(jose))).body;
    expect(after.log.map((one: { status: string }) => one.status)).toEqual(['sent', 'sent']);
    expect(after.log[1]).not.toHaveProperty('message');
    expect(after.log.map((one: unknown) => whatsappRetryOf(one as never, after))).toEqual([null, null]);
  });

  it('a group that is no longer the client\'s leaves the files in the chat and a failed line in the tab, to send again', async () => {
    await upload(jose, 'u1', batch(1, { waGroupKey: '120363999999999999@g.us', waServiceId: '', caption: ' Avance km 3 ' })).expect(201);
    await settle();
    expect(calls).toEqual([]);
    const entry = await ClientWhatsappEntryModel.findOne().lean();
    expect(entry).toMatchObject({ kind: 'files', status: 'failed', message: 'Ese grupo ya no es de este cliente.', text: 'Avance km 3' });
  });
});

describe('POST whatsapp/messages', () => {
  it('an admin writes to the group as the company; it stays in the tab', async () => {
    const reply = await request(app).post(`${base()}/messages`).set(auth(jose)).send({ text: '  Mañana 7 a. m. empezamos  ', groupKey: GROUP.id });
    expect(reply.status).toBe(200);
    expect(calls[0]).toMatchObject({ tool: WHATSAPP_TEXT_TOOL, serviceId: 'srv-318', context: { mensaje: 'Mañana 7 a. m. empezamos' } });
    expect(reply.body.entry).toMatchObject({ kind: 'text', text: 'Mañana 7 a. m. empezamos', status: 'sent', group: GROUP.name, by: 'José' });
    expect((await request(app).get(base()).set(auth(jose))).body.log).toHaveLength(1);
  });
  it('a refusal comes back as it is, and nothing is kept', async () => {
    refusal = 'Solo un administrador del espacio…';
    const reply = await request(app).post(`${base()}/messages`).set(auth(jose)).send({ text: 'Hola', groupKey: GROUP.id });
    expect(reply.status).toBe(502);
    expect(reply.body.message).toBe('Solo un administrador del espacio…');
    expect(await ClientWhatsappEntryModel.countDocuments()).toBe(0);
  });
  it('a member cannot write', async () => {
    expect((await request(app).post(`${base()}/messages`).set(auth(ana)).send({ text: 'Hola', groupKey: GROUP.id })).status).toBe(403);
  });
});

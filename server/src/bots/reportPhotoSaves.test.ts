import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { fieldDocumentOf, REPORT_PHOTO_NO_ID, REPORT_PHOTO_REMOVE_TOOL, REPORT_PHOTO_TOOL, type CommandOutcome, type FieldDocument, type FormRunDeps, type ServiceReport } from '@lilachat/shared';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';
import { ClientChannelModel } from './botClients.js';
import { configureReportPhotos } from './reportPhotoSaves.js';

/** «Agregar al informe» (José 23/12): chat photos to a draft report's tramo through Portal, one call per photo. */
let mongo: MongoMemoryServer;
let jose: Types.ObjectId;
let outsider: Types.ObjectId;
let spaceId: Types.ObjectId;
let chatId: Types.ObjectId;
let calls: { tool: string; serviceId: string; context: Record<string, unknown> }[] = [];
let emitted: { event: string; frame: { seq: number; reportCopies: { status: string }[] } }[] = [];
let toolRefusal: string | null = null;
/** Portal's answer reaching us without `data.fotoId` (E2E 24/12: lost between Portal and Obrix). */
let withoutId = false;
let photosInReport = 2;
/** Holds Portal's answer to the add until released, to take a photo out while it is still going. */
let hold: Promise<void> | null = null;
let documentOf: () => FieldDocument = () => imprimacion('rep-1');
const app = buildApp();
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' })}` });
const add = (who: Types.ObjectId, body: object) => request(app).post(`/api/workspaces/${spaceId}/clients/cli-cvs/report-photos`).set(auth(who)).send(body);
const remove = (body: object) => request(app).post(`/api/workspaces/${spaceId}/clients/cli-cvs/report-photos/remove`).set(auth(jose)).send(body);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function settle(): Promise<void> {
  await pause(30);
  for (let tries = 0; tries < 100 && (await MessageModel.exists({ 'reportCopies.status': 'saving' })); tries += 1) await pause(20);
}
const body = (over: object = {}) => ({ serviceId: 'srv-318', reportId: 'rep-1', type: 'CTL-IMP', tramoId: 'control-1', seqs: [1, 2], ...over });

function imprimacion(id: string): FieldDocument {
  const photo = { type: 'object', properties: { foto: { type: 'string', title: 'Foto', 'x-input': 'photo' } } };
  return fieldDocumentOf({
    id, type: 'CTL-IMP', title: 'Control de imprimación', status: 'draft', forms: { ubicacion: { type: 'object', properties: { tramo: { type: 'string' } } }, fotos: photo },
    sections: [{
      id: 'controles', kind: 'repeat', title: 'Tramos', itemTitle: 'Tramo', state: 'partial',
      template: [{ id: 'ubicacion', title: 'Ubicación', form: 'ubicacion' }, { id: 'fotos', title: 'Fotos', form: 'fotos', tool: REPORT_PHOTO_TOOL }],
      items: [
        { id: 'control-1', title: 'Tramo 1', summary: ['0+000 a 0+050'], sections: [{ id: 'fotos', values: { fotos: Array.from({ length: photosInReport }, (_one, index) => ({ id: `f${index}`, url: `https://x/${index}.jpg` })) } }] },
        { id: 'control-2', title: 'Tramo 2', sections: [] },
      ],
    }],
    publish: {},
  })!;
}

function fresado(): FieldDocument {
  return fieldDocumentOf({
    id: 'rep-1', type: 'FRE-PAV', title: 'Fresado de pavimento', status: 'draft', forms: { fotos: { type: 'object', properties: { foto: { type: 'string', 'x-input': 'photo' } } } },
    sections: [{
      id: 'tramos', kind: 'repeat', title: 'Tramos fresados', itemTitle: 'Tramo',
      template: [{ id: 'foto-antes', title: 'Foto antes', form: 'fotos', tool: 'agregar_foto_de_parte', photoKind: 'ANTES' }, { id: 'foto-durante', title: 'Foto durante', form: 'fotos', tool: 'agregar_foto_de_parte', photoKind: 'DURANTE' }],
      items: [{ id: 'tramo-1', title: 'Tramo 1', sections: [] }],
    }],
    publish: {},
  })!;
}

const reports: ServiceReport[] = [
  { id: 'rep-1', title: 'Control de imprimación 22/12', typeLabel: 'Control de imprimación', date: '2026-12-22', status: { label: 'Borrador', tone: 'warn' } },
  { id: 'rep-2', title: 'Área adicional 22/12', typeLabel: 'Área adicional', status: { label: 'Borrador', tone: 'warn' } },
  { id: 'rep-3', title: 'Control de pista 20/12', typeLabel: 'Control de pista', status: { label: 'Publicado', tone: 'ok' } },
];

function fakeRunner(_asked: unknown, where: { serviceId: string }, tool: string, context: Record<string, unknown>): FormRunDeps {
  calls.push({ tool, serviceId: where.serviceId, context });
  const photoId = `foto-${calls.length}`;
  const outcome: CommandOutcome = toolRefusal
    ? { commandId: 'c1', appId: 'a', appName: 'Portal', outcome: 'failed', message: toolRefusal }
    : { commandId: 'c1', appId: 'a', appName: 'Portal', outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Foto agregada.', ...(withoutId ? {} : { data: { fotoId: photoId } }) } };
  const waiting = hold;
  return { open: async () => ({ ok: true, data: { ...outcome, outcome: 'form' } }), submit: async () => { if (waiting && tool === REPORT_PHOTO_TOOL) await waiting; return { ok: true, outcome }; }, notice: async () => null };
}

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_report_photos_test'));
  configureReportPhotos({
    runner: fakeRunner as never,
    reports: async () => reports,
    document: async (_where, _type, reportId) => (reportId === 'rep-1' ? documentOf() : { message: 'No se pudo abrir el informe' }),
    emit: (_members, event, frame) => emitted.push({ event, frame: frame as never }),
    now: () => new Date('2026-12-22T14:30:00.000Z'),
    fileUrl: (id) => `https://obrix.test/api/bots/files/m-${id}.sig`,
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  calls = [];
  emitted = [];
  toolRefusal = null;
  withoutId = false;
  photosInReport = 2;
  hold = null;
  documentOf = () => imprimacion('rep-1');
  await Promise.all([UserModel, ChatModel, MessageModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, ClientChannelModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  [jose, outsider] = (await UserModel.create([{ phone: '51902049935', name: 'José' }, { phone: '51911111111', name: 'Otro' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId];
  spaceId = (await WorkspaceModel.create({ name: 'Test', ownerId: jose, joinCode: 'TEST-7K3P' }))._id;
  await WorkspaceMemberModel.create([{ workspaceId: spaceId, userId: jose, phone: '51902049935', role: 'owner', status: 'active' }, { workspaceId: spaceId, userId: outsider, phone: '51911111111', role: 'member', status: 'active' }]);
  const botUser = (await UserModel.create({ phone: 'bot-portal', name: 'Portal' }))._id;
  const appDoc = await BotAppModel.create({ clientId: 'lca_portal', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://agentes.example.com/cb'], webhookUrl: 'https://agentes.example.com/hook' });
  await BotInstallationModel.create({ appId: appDoc._id, workspaceId: spaceId, botUserId: botUser, tokenHash: 'h1', signingSecret: 'secret', installedBy: jose });
  chatId = (await ChatModel.create({ kind: 'group', name: 'constructora-via-sur', workspaceId: spaceId, channel: { visibility: 'private' }, members: [{ userId: botUser, role: 'member' }, { userId: jose, role: 'admin' }], lastSeq: 3 }))._id;
  await ClientChannelModel.create({ workspaceId: spaceId, appId: appDoc._id, clientId: 'cli-cvs', chatId, name: 'Constructora Vía Sur', services: [{ id: 'srv-318', name: 'Imprimación', status: 'in_progress' }] });
  await MessageModel.create([
    { chatId, seq: 1, senderId: jose, clientKey: 'k1', kind: 'image', media: { mediaId: 'i1', url: '/media/c/1.jpg', mime: 'image/jpeg', stamped: true }, at: new Date('2026-12-22T14:12:04.000Z') },
    { chatId, seq: 2, senderId: jose, clientKey: 'k2', kind: 'image', media: { mediaId: 'i2', url: '/media/c/2.jpg', mime: 'image/jpeg' }, at: new Date('2026-12-22T14:13:00.000Z') },
    { chatId, seq: 3, senderId: jose, clientKey: 'k3', kind: 'video', media: { mediaId: 'v1', url: '/media/c/3.mp4', mime: 'video/mp4' }, at: new Date('2026-12-22T14:14:00.000Z') },
  ]);
});

describe('the sheet\'s reports', () => {
  it('every draft of the service: a CTL-IMP with its tramos and photos, an area off with why; never a published one', async () => {
    const response = await request(app).get(`/api/workspaces/${spaceId}/clients/cli-cvs/services/srv-318/report-photos`).set(auth(jose)).expect(200);
    expect(response.body.targets).toEqual([
      { id: 'rep-1', type: 'CTL-IMP', title: 'Control de imprimación', day: '2026-12-22', photos: 2, tramos: [{ id: 'control-1', title: 'Tramo 1', summary: '0+000 a 0+050' }, { id: 'control-2', title: 'Tramo 2' }], tool: REPORT_PHOTO_TOOL },
      { id: 'rep-2', type: 'IAA', title: 'Área adicional', photos: 0, tramos: null, blocked: 'Todavía no recibe fotos del chat' },
    ]);
    await request(app).get(`/api/workspaces/${spaceId}/clients/cli-cvs/services/srv-318/report-photos`).set(auth(outsider)).expect(404);
  });
});

describe('adding chat photos to a report', () => {
  it('answers «saving», then each photo goes to Portal with its hour, its key and Obrix\'s stamp, and the bubble learns its fotoId', async () => {
    // Portal waits until the 202 is read: on a busy machine the first photo landed before it (quick-check 24/12).
    let release = () => undefined as void;
    hold = new Promise<void>((resolve) => { release = resolve; });
    const response = await add(jose, body({ description: 'Bandeja 2' })).expect(202);
    release();
    await settle();
    expect(response.body.copies.map((one: { reportCopies: { status: string }[] }) => one.reportCopies[0]?.status)).toEqual(['saving', 'saving']);
    expect(calls.map((one) => one.tool)).toEqual([REPORT_PHOTO_TOOL, REPORT_PHOTO_TOOL]);
    const [first, second] = calls.map((one) => one.context);
    expect(first).not.toHaveProperty('tipoFoto');
    expect(first).toEqual({ informeId: 'rep-1', tramoId: 'control-1', foto: expect.stringMatching(/^https:\/\/obrix\.test\/api\/bots\/files\/m-/), at: '2026-12-22T14:12:04.000Z', clientKey: expect.stringMatching(/^chat-[0-9a-f]{40}$/), descripcion: 'Bandeja 2', selloLilachat: true });
    expect(second).not.toHaveProperty('selloLilachat');
    expect(second).not.toHaveProperty('enviarAlGrupo');
    const stored = await MessageModel.find({ chatId, seq: { $in: [1, 2] } }).sort({ seq: 1 }).lean();
    expect(stored.map((one) => one.reportCopies)).toEqual([
      [expect.objectContaining({ serviceId: 'srv-318', reportId: 'rep-1', tramoId: 'control-1', label: 'Control de imprimación › Tramo 1', status: 'done', photoId: 'foto-1', by: String(jose) })],
      [expect.objectContaining({ status: 'done', photoId: 'foto-2' })],
    ]);
    expect(emitted.map((one) => [one.event, one.frame.seq, one.frame.reportCopies[0]?.status])).toEqual([['msg.reportCopy', 1, 'saving'], ['msg.reportCopy', 2, 'saving'], ['msg.reportCopy', 1, 'done'], ['msg.reportCopy', 2, 'done']]);
  });

  it('a photo already in that tramo is not sent again; in another tramo it goes', async () => {
    await add(jose, body({ seqs: [1] }));
    await settle();
    calls = [];
    await add(jose, body({ seqs: [1] })).expect(200);
    expect(calls).toEqual([]);
    await add(jose, body({ seqs: [1], tramoId: 'control-2' })).expect(202);
    await settle();
    expect(calls.map((one) => one.context.tramoId)).toEqual(['control-2']);
    expect((await MessageModel.findOne({ chatId, seq: 1 }).lean())?.reportCopies?.map((one) => one.tramoId)).toEqual(['control-1', 'control-2']);
  });

  it('refuses a tramo the report lacks, a video, a report with no room, and anyone outside the channel', async () => {
    expect((await add(jose, body({ tramoId: 'control-9' })).expect(409)).body.message).toBe('Ese tramo no está en el informe.');
    await add(jose, body({ seqs: [3] })).expect(400);
    photosInReport = 19;
    expect((await add(jose, body()).expect(409)).body.message).toBe('Este informe tiene 19 de 20 fotos: caben 1.');
    await add(outsider, body()).expect(404);
    expect((await add(jose, body({ reportId: 'rep-2', type: 'IAA' })).expect(409)).body.message).toBe('No se pudo abrir el informe');
    expect(calls).toEqual([]);
  });

  it('a FRE-PAV tramo\'s photo goes by agregar_foto_de_parte with its moment as tipoFoto; without the moment it is refused', async () => {
    documentOf = () => fresado();
    expect((await add(jose, body({ type: 'FRE-PAV', tramoId: 'tramo-1', seqs: [1] })).expect(409)).body.message).toBe('Elige el momento de la foto.');
    await add(jose, body({ type: 'FRE-PAV', tramoId: 'tramo-1', seqs: [1], photoKind: 'DURANTE' })).expect(202);
    await settle();
    expect(calls.map((one) => [one.tool, one.context.tipoFoto])).toEqual([['agregar_foto_de_parte', 'DURANTE']]);
    expect((await MessageModel.findOne({ chatId, seq: 1 }).lean())?.reportCopies?.[0]?.label).toBe('Fresado de pavimento › Tramo 1 · Foto durante');
  });

  it('Portal refusing a photo leaves its copy failed, with Portal\'s reason', async () => {
    toolRefusal = 'La hora de la foto está en el futuro.';
    await add(jose, body({ seqs: [2] })).expect(202);
    await settle();
    expect((await MessageModel.findOne({ chatId, seq: 2 }).lean())?.reportCopies).toEqual([expect.objectContaining({ status: 'failed', message: 'La hora de la foto está en el futuro.' })]);
  });
});

describe('taking a photo out of the report', () => {
  it('Portal removes it by its fotoId and the bubble forgets it', async () => {
    await add(jose, body({ seqs: [1] }));
    await settle();
    calls = [];
    await remove({ serviceId: 'srv-318', reportId: 'rep-1', tramoId: 'control-1', seqs: [1] }).expect(200);
    expect(calls).toEqual([{ tool: REPORT_PHOTO_REMOVE_TOOL, serviceId: 'srv-318', context: { informeId: 'rep-1', fotoId: 'foto-1' } }]);
    expect((await MessageModel.findOne({ chatId, seq: 1 }).lean())?.reportCopies).toEqual([]);
  });

  it('«Deshacer» while it is still going: the copy goes at once and Portal\'s photo is taken out when it lands', async () => {
    let release = () => undefined as void;
    hold = new Promise<void>((resolve) => { release = resolve; });
    await add(jose, body({ seqs: [1] })).expect(202);
    await remove({ serviceId: 'srv-318', reportId: 'rep-1', tramoId: 'control-1', seqs: [1] }).expect(200);
    expect((await MessageModel.findOne({ chatId, seq: 1 }).lean())?.reportCopies).toEqual([]);
    release();
    for (let tries = 0; tries < 50 && calls.length < 2; tries += 1) await pause(20);
    expect(calls.map((one) => [one.tool, one.context.fotoId ?? null])).toEqual([[REPORT_PHOTO_TOOL, null], [REPORT_PHOTO_REMOVE_TOOL, 'foto-1']]);
  });

  it('a photo Portal took with no fotoId is not «removed»: the removal is refused and its chip stays (E2E 24/12)', async () => {
    withoutId = true;
    await add(jose, body({ seqs: [1] }));
    await settle();
    calls = [];
    const refused = await remove({ serviceId: 'srv-318', reportId: 'rep-1', tramoId: 'control-1', seqs: [1] }).expect(409);
    expect(refused.body).toEqual({ error: 'no_photo_id', message: REPORT_PHOTO_NO_ID });
    expect(calls).toEqual([]);
    expect((await MessageModel.findOne({ chatId, seq: 1 }).lean())?.reportCopies?.map((one) => [one.tramoId, one.status])).toEqual([['control-1', 'done']]);
    expect(emitted.at(-1)?.frame.reportCopies.map((one) => one.status)).toEqual(['done']);
  });

  it('«Deshacer» while it is going and Portal answers with no fotoId: the chip comes back, since the photo stayed in Portal', async () => {
    withoutId = true;
    let release = () => undefined as void;
    hold = new Promise<void>((resolve) => { release = resolve; });
    await add(jose, body({ seqs: [1] })).expect(202);
    await remove({ serviceId: 'srv-318', reportId: 'rep-1', tramoId: 'control-1', seqs: [1] }).expect(200);
    release();
    for (let tries = 0; tries < 50 && !(await MessageModel.exists({ chatId, seq: 1, 'reportCopies.status': 'done' })); tries += 1) await pause(20);
    expect(calls.map((one) => one.tool)).toEqual([REPORT_PHOTO_TOOL]);
    expect((await MessageModel.findOne({ chatId, seq: 1 }).lean())?.reportCopies?.map((one) => [one.tramoId, one.status, one.photoId ?? null])).toEqual([['control-1', 'done', null]]);
  });
});

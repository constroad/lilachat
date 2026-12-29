import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import { gzipSync } from 'node:zlib';
import request from 'supertest';
import { whatsappFilePdfPath, whatsappFilePlanPath, whatsappFileThumbPath, type FormRunDeps } from '@lilachat/shared';
import { startTestMongo } from '../testMongo.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';
import { ClientChannelModel } from './botClients.js';

const service = vi.hoisted(() => ({ officePdfOf: vi.fn(), hasCachedPdf: vi.fn(), cadPlanOf: vi.fn(), hasCachedPlan: vi.fn(), planThumbOf: vi.fn(), hasPlanThumb: vi.fn() }));
vi.mock('../officePdf/officePdfService.js', () => service);
const { buildApp } = await import('../app.js');
const { configureClientWhatsapp } = await import('./clientWhatsapp.js');
const { resetOfficePdfLimits } = await import('../officePdfRoutes.js');

/**
 * José 29/12: «si en un tab de un canal de cliente me envían un archivo cad, ¿puedo convertirlo en PDF?». The PDF of a
 * group's document, for the tab's readers only, and posted nowhere.
 */
let mongo: MongoMemoryServer;
let work: string;
let pdfPath: string;
let planPath: string;
let thumbPath: string;
let jose: Types.ObjectId;
let rosa: Types.ObjectId;
let spaceId: Types.ObjectId;
let mirrorChat: Types.ObjectId;
const NOW = new Date('2026-12-29T15:00:00.000Z');
const GROUP = { id: '120363000000000003@g.us', name: 'OBRA AUCALLAMA' };
const OTHER_GROUP = '120363000000000099@g.us';
const PDF = '%PDF-1.4 plan';
const app = buildApp();
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' })}` });
const pdfOf = (messageId: unknown) => whatsappFilePdfPath(String(spaceId), 'cli-copsac', String(messageId));
const runner = (): FormRunDeps => ({ open: async () => ({ ok: false }), submit: async () => ({ ok: false }), notice: async () => null }) as never;

/** A mirror agentes keeps of a WhatsApp group, in a space of `ownerId`. */
async function mirrorOf(waId: string, ownerId: Types.ObjectId): Promise<Types.ObjectId> {
  const space = (await WorkspaceModel.create({ name: 'Dali', ownerId, joinCode: `D-${new Types.ObjectId()}` }))._id;
  return (await ChatModel.create({ kind: 'group', name: 'Espejo', workspaceId: space, channel: { visibility: 'private' }, whatsappId: waId, members: [], lastSeq: 9 }))._id;
}

async function fileIn(chatId: Types.ObjectId, seq: number, media: Record<string, unknown>, extra: Record<string, unknown> = {}): Promise<Types.ObjectId> {
  return (await MessageModel.create({ chatId, seq, senderId: new Types.ObjectId(), clientKey: `f-${seq}-${chatId}`, kind: 'file', media, prospect: { name: 'Ing. Pérez', phone: '51940288742' }, at: NOW, ...extra }))._id;
}

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_client_whatsapp_pdf_test'));
  configureClientWhatsapp({ runner: runner as never, emit: () => undefined, now: () => NOW, fileUrl: (id) => `https://obrix.example.com/api/bots/files/${id}` });
  work = await mkdtemp(path.join(os.tmpdir(), 'wa-pdf-'));
  pdfPath = path.join(work, 'plan.pdf');
  await writeFile(pdfPath, PDF);
  planPath = path.join(work, 'plan.json.gz');
  await writeFile(planPath, gzipSync(JSON.stringify({ v: 1 })));
  thumbPath = path.join(work, 'plan.thumb.json');
  await writeFile(thumbPath, JSON.stringify({ version: 'AutoCAD 2010', dark: null, light: null }));
});

afterAll(async () => {
  await rm(work, { recursive: true, force: true });
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  resetOfficePdfLimits();
  service.officePdfOf.mockReset().mockResolvedValue({ ok: true, path: pdfPath });
  service.hasCachedPdf.mockReset().mockResolvedValue(false);
  service.cadPlanOf.mockReset().mockResolvedValue({ ok: true, path: planPath });
  service.planThumbOf.mockReset().mockResolvedValue({ ok: true, path: thumbPath });
  service.hasPlanThumb.mockReset().mockResolvedValue(false);
  service.hasCachedPlan.mockReset().mockResolvedValue(false);
  await Promise.all([UserModel, ChatModel, MessageModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, ClientChannelModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  [jose, rosa] = (await UserModel.create([{ phone: '902049935', name: 'José' }, { phone: '903440371', name: 'Rosa' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId];
  spaceId = (await WorkspaceModel.create({ name: 'COPSAC', ownerId: jose, joinCode: 'TEST-CAD1' }))._id;
  await WorkspaceMemberModel.create([
    { workspaceId: spaceId, userId: jose, phone: '902049935', role: 'owner', status: 'active' },
    { workspaceId: spaceId, userId: rosa, phone: '903440371', role: 'member', status: 'active' },
  ]);
  const appDoc = await BotAppModel.create({ clientId: 'lca_portal', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://agentes.example.com/cb'], webhookUrl: 'https://agentes.example.com/hook' });
  await BotInstallationModel.create({ appId: appDoc._id, workspaceId: spaceId, botUserId: new Types.ObjectId(), tokenHash: 'h1', signingSecret: 'secret', installedBy: jose });
  const chatId = (await ChatModel.create({ kind: 'group', name: 'corporacion-copsac', workspaceId: spaceId, channel: { visibility: 'private' }, members: [{ userId: jose, role: 'admin' }, { userId: rosa, role: 'member' }], lastSeq: 0 }))._id;
  await ClientChannelModel.create({ workspaceId: spaceId, appId: appDoc._id, clientId: 'cli-copsac', chatId, name: 'CORPORACION COPSAC', whatsappGroup: GROUP, services: [] });
  mirrorChat = await mirrorOf(GROUP.id, jose);
});

describe('GET …/whatsapp/files/:messageId/pdf (José 29/12)', () => {
  it('an admin sees the plan the group sent as a PDF, and nothing is posted anywhere', async () => {
    // Arrange
    const plan = await fileIn(mirrorChat, 1, { url: '/media/wa/planta.dwg', mime: 'application/octet-stream', fileName: 'Planta típica.dwg', sizeBytes: 20154 });
    const messagesBefore = await MessageModel.countDocuments({});
    // Act
    const response = await request(app).get(pdfOf(plan)).set(auth(jose)).expect(200);
    // Assert
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toBe(`inline; filename*=UTF-8''${encodeURIComponent('Planta típica.pdf')}`);
    expect(service.officePdfOf).toHaveBeenCalledWith({ url: '/media/wa/planta.dwg', fileName: 'Planta típica.dwg', mime: 'application/octet-stream', sizeBytes: 20154 });
    expect(await MessageModel.countDocuments({})).toBe(messagesBefore);
    expect((await ChatModel.findById(mirrorChat).lean())?.members).toEqual([]);
  });

  it('a Word of the group converts the same way', async () => {
    // Arrange
    const word = await fileIn(mirrorChat, 2, { url: '/media/wa/informe.docx', fileName: 'Informe.docx' });
    // Act / Assert
    await request(app).get(pdfOf(word)).set(auth(jose)).expect(200);
  });

  it('only the tab\'s readers: a member who is not an admin is refused, and so is a stranger', async () => {
    // Arrange
    const plan = await fileIn(mirrorChat, 1, { url: '/media/wa/planta.dxf', fileName: 'planta.dxf' });
    const stranger = (await UserModel.create({ phone: '911111111', name: 'Otro' }))._id;
    // Act / Assert
    await request(app).get(pdfOf(plan)).set(auth(rosa)).expect(403);
    expect((await request(app).get(pdfOf(plan)).set(auth(stranger))).status).toBeGreaterThanOrEqual(403);
    await request(app).get(pdfOf(plan)).expect(401);
    expect(service.officePdfOf).not.toHaveBeenCalled();
  });

  it('never a file of another group, of another owner\'s copy, deleted, or that is not a document', async () => {
    // Arrange
    const otherGroup = await fileIn(await mirrorOf(OTHER_GROUP, jose), 1, { url: '/media/wa/otro.dwg', fileName: 'otro.dwg' });
    const otherOwner = await fileIn(await mirrorOf(GROUP.id, new Types.ObjectId()), 1, { url: '/media/wa/ajeno.dwg', fileName: 'ajeno.dwg' });
    const deleted = await fileIn(mirrorChat, 3, { url: '/media/wa/borrado.dwg', fileName: 'borrado.dwg' }, { deletedAt: NOW });
    const photo = await fileIn(mirrorChat, 4, { url: '/media/wa/foto.jpg', fileName: 'foto.jpg', mime: 'image/jpeg' });
    // Act / Assert
    for (const id of [otherGroup, otherOwner, deleted, photo, new Types.ObjectId(), 'no-es-un-id']) await request(app).get(pdfOf(id)).set(auth(jose)).expect(404);
    expect(service.officePdfOf).not.toHaveBeenCalled();
  });

  it('passes on why a plan could not be converted', async () => {
    // Arrange
    const plan = await fileIn(mirrorChat, 1, { url: '/media/wa/planta.dwg', fileName: 'planta.dwg' });
    service.officePdfOf.mockResolvedValue({ ok: false, status: 422, message: 'No se pudo convertir este plano. Descárgalo para verlo.' });
    // Act
    const response = await request(app).get(pdfOf(plan)).set(auth(jose)).expect(422);
    // Assert
    expect(response.body.message).toBe('No se pudo convertir este plano. Descárgalo para verlo.');
  });
});

describe('GET …/whatsapp/files/:messageId/plan (José 29/12)', () => {
  const planOf = (messageId: unknown) => whatsappFilePlanPath(String(spaceId), 'cli-copsac', String(messageId));

  it('an admin opens the plan the group sent in the plan viewer, and nothing is posted anywhere', async () => {
    // Arrange
    const plan = await fileIn(mirrorChat, 1, { url: '/media/wa/cortes.dxf', mime: 'application/octet-stream', fileName: 'Cortes.dxf', sizeBytes: 9000 });
    const messagesBefore = await MessageModel.countDocuments({});
    // Act
    const response = await request(app).get(planOf(plan)).set(auth(jose)).expect(200);
    // Assert
    expect(response.body).toEqual({ v: 1 });
    expect(service.cadPlanOf).toHaveBeenCalledWith({ url: '/media/wa/cortes.dxf', fileName: 'Cortes.dxf', mime: 'application/octet-stream', sizeBytes: 9000 });
    expect(await MessageModel.countDocuments({})).toBe(messagesBefore);
    expect((await ChatModel.findById(mirrorChat).lean())?.members).toEqual([]);
  });

  it('a Word of the group has no plan, and a member who is not an admin is refused', async () => {
    // Arrange
    const word = await fileIn(mirrorChat, 2, { url: '/media/wa/informe.docx', fileName: 'Informe.docx' });
    const plan = await fileIn(mirrorChat, 3, { url: '/media/wa/planta.dwg', fileName: 'Planta.dwg' });
    // Act / Assert
    await request(app).get(planOf(word)).set(auth(jose)).expect(404);
    await request(app).get(planOf(plan)).set(auth(rosa)).expect(403);
    await request(app).get(planOf('no-es-un-id')).set(auth(jose)).expect(404);
    expect(service.cadPlanOf).not.toHaveBeenCalled();
  });
});


describe('GET …/whatsapp/files/:messageId/plan-thumb (José 29/12)', () => {
  const thumbOf = (messageId: unknown) => whatsappFileThumbPath(String(spaceId), 'cli-copsac', String(messageId));

  it('an admin gets the card of the plan the group sent; a Word has none and a member is refused', async () => {
    // Arrange
    const plan = await fileIn(mirrorChat, 1, { url: '/media/wa/cortes.dxf', fileName: 'Cortes.dxf', sizeBytes: 9000 });
    const word = await fileIn(mirrorChat, 2, { url: '/media/wa/informe.docx', fileName: 'Informe.docx' });
    // Act
    const response = await request(app).get(thumbOf(plan)).set(auth(jose)).expect(200);
    // Assert
    expect(response.body).toEqual({ version: 'AutoCAD 2010', dark: null, light: null });
    await request(app).get(thumbOf(word)).set(auth(jose)).expect(404);
    await request(app).get(thumbOf(plan)).set(auth(rosa)).expect(403);
  });
});

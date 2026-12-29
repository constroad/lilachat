import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { officePdfPath } from '@lilachat/shared';
import { startTestMongo } from '../testMongo.js';
import { UserModel } from '../models.js';
import { ChatModel, MessageModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import type { MediaUploader } from '../mediaClient.js';
import { BotAppModel, BotInstallationModel, OAuthCodeModel } from './botModels.js';
import { configureDevelopers } from './botApps.js';
import { forgetBots } from './botRegistry.js';
import { sha256 } from './botSecrets.js';

const service = vi.hoisted(() => ({ officePdfOf: vi.fn(), hasCachedPdf: vi.fn(), cadPlanOf: vi.fn(), hasCachedPlan: vi.fn(), planThumbOf: vi.fn(), hasPlanThumb: vi.fn() }));
vi.mock('../officePdf/officePdfService.js', () => service);
const { buildApp } = await import('../app.js');
const { resetOfficePdfLimits } = await import('../officePdfRoutes.js');
const { BotUploadModel } = await import('./botUploads.js');
const { WhatsappChannelModel } = await import('./botWhatsapp.js');

/**
 * José 29/12: «Convertir a PDF» for a plan or a Word in the WhatsApp group's channel of Dali's space, as agentes
 * really posts it (an upload, then `files: [{ file_id }]` to `whatsapp`), and for the files that were already there.
 * In that channel the PDF is only SEEN: posting it would send it to the client's WhatsApp group (agentes forwards what
 * a person writes there).
 */
const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../officePdf/fixtures/plano-prueba.dwg');
const REDIRECT = 'https://agentes.example.com/canales/lilachat/vuelta';
const VERIFIER = 'v'.repeat(64);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const GROUP = '120363012345678901@g.us';
const asLila = { Authorization: `Basic ${Buffer.from('lca_dev_lila:lcx_dev_secret').toString('base64')}` };
const asUser = (userId: () => Types.ObjectId) => ({ get Authorization() { return `Bearer ${signSession({ userId: String(userId()), deviceId: `d-${userId()}`, email: 'x' })}`; } });
const asBot = (token: string) => ({ Authorization: `Bearer ${token}` });
const uploader: MediaUploader = {
  async upload(params) { return { ok: true, media: { url: `/media/bot/${params.fileName}`, storageName: `st-${params.fileName}`, sizeBytes: params.bytes.length } }; },
  async uploadFile(params) { return { ok: true, media: { url: `/media/chat/${params.fileName}`, storageName: params.fileName, sizeBytes: params.sizeBytes, pages: 1 } }; },
};
const app = buildApp({ mediaUploader: uploader });
let mongo: MongoMemoryServer;
let work: string;
let pdfPath: string;
let jose: Types.ObjectId;
let ana: Types.ObjectId;
let spaceId: Types.ObjectId;

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_whatsapp_mirror_pdf'));
  configureDevelopers(['lca_dev_lila']);
  work = await mkdtemp(path.join(os.tmpdir(), 'mirror-pdf-'));
  pdfPath = path.join(work, 'plan.pdf');
  await writeFile(pdfPath, '%PDF-1.4 plan');
});
afterAll(async () => {
  await rm(work, { recursive: true, force: true });
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  forgetBots();
  resetOfficePdfLimits();
  service.officePdfOf.mockReset().mockResolvedValue({ ok: true, path: pdfPath });
  service.hasCachedPdf.mockReset().mockResolvedValue(false);
  await Promise.all([UserModel, ChatModel, MessageModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, OAuthCodeModel, WhatsappChannelModel, BotUploadModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  [jose, ana] = (await UserModel.create([{ phone: '51902049935', name: 'José' }, { phone: '51987654321', name: 'Ana' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId];
  spaceId = (await WorkspaceModel.create({ name: 'Dali', ownerId: jose, joinCode: 'DALI-7K3P' }))._id;
  await WorkspaceMemberModel.create([
    { workspaceId: spaceId, userId: jose, phone: '51902049935', role: 'owner', status: 'active' },
    { workspaceId: spaceId, userId: ana, phone: '51987654321', role: 'member', status: 'active' },
  ]);
  await BotAppModel.create({ clientId: 'lca_dev_lila', clientSecretHash: sha256('lcx_dev_secret'), name: 'Lila', redirectUris: [REDIRECT], webhookUrl: 'http://127.0.0.1:9/events' });
});

async function installDali(): Promise<string> {
  const { body } = await request(app).post('/api/bots/apps').set(asLila).send({ key: 'dali', name: 'Dali', redirect_uri: REDIRECT, webhook_url: 'http://127.0.0.1:9/events' }).expect(201);
  const authorized = await request(app).post('/api/oauth/authorize').set(asUser(() => jose)).send({ client_id: body.client_id, redirect_uri: REDIRECT, state: 'state-0123456789abcdef', code_challenge: CHALLENGE, code_challenge_method: 'S256', space_id: String(spaceId), decision: 'approve' }).expect(200);
  const token = await request(app).post('/api/oauth/token').send({ grant_type: 'authorization_code', code: new URL(authorized.body.redirect).searchParams.get('code'), redirect_uri: REDIRECT, client_id: body.client_id, client_secret: body.client_secret, code_verifier: VERIFIER }).expect(200);
  return token.body.access_token;
}

/** The group's channel and a DWG posted in it exactly as agentes does (`inbox/mirror.ts`). */
async function planFromTheGroup(token: string): Promise<{ chatId: string; seq: number }> {
  const created = await request(app).put(`/api/bots/whatsapp/${encodeURIComponent(GROUP)}`).set(asBot(token)).send({ title: 'OBRA AUCALLAMA', is_group: true }).expect(201);
  const uploaded = await request(app).post('/api/bots/files').set(asBot(token)).attach('file', await readFile(FIXTURE), { filename: 'Planta típica.dwg', contentType: 'application/octet-stream' }).expect(201);
  const posted = await request(app).post('/api/bots/messages').set(asBot(token)).send({ whatsapp: GROUP, files: [{ file_id: uploaded.body.file_id }], as_contact: { name: 'Ing. Pérez', phone: '51940288742' }, idempotency_key: 'wamid.plan' }).expect(201);
  return { chatId: created.body.whatsapp.channel.id, seq: posted.body.message.seq };
}

describe('a plan in the WhatsApp group\'s channel (José 29/12)', () => {
  it('arrives as the message\'s own file, so any member of the space sees it as a PDF', async () => {
    // Arrange
    const plan = await planFromTheGroup(await installDali());
    // Act
    const shown = await request(app).get(officePdfPath(plan.chatId, plan.seq)).set(asUser(() => ana)).expect(200);
    // Assert
    expect(shown.headers['content-type']).toBe('application/pdf');
    expect(service.officePdfOf).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'Planta típica.dwg' }));
    expect(await MessageModel.findOne({ chatId: plan.chatId, seq: plan.seq }).select('kind media.fileName').lean()).toMatchObject({ kind: 'file', media: { fileName: 'Planta típica.dwg' } });
  });

  it('the PDF is never posted there: it would reach the client\'s WhatsApp group', async () => {
    // Arrange
    const plan = await planFromTheGroup(await installDali());
    // Act
    const refused = await request(app).post(officePdfPath(plan.chatId, plan.seq)).set(asUser(() => ana)).send({ clientKey: 'pdf-1' }).expect(409);
    // Assert
    expect(refused.body.message).toBe('En el canal de un grupo de WhatsApp el PDF solo se ve aquí: no se envía al grupo.');
    expect(await MessageModel.countDocuments({ chatId: plan.chatId })).toBe(1);
    expect(service.officePdfOf).not.toHaveBeenCalled();
  });

  it('a file sent long before plans converted needs no migration: it converts when asked', async () => {
    // Arrange: a message as agentes left it in November, without a size.
    const plan = await planFromTheGroup(await installDali());
    const old = await MessageModel.create({ chatId: plan.chatId, seq: plan.seq + 1, senderId: new Types.ObjectId(), clientKey: 'bot:old:wamid.0', kind: 'file', media: { mediaId: 'st-old', url: '/media/bot/cortes.dxf', mime: 'application/octet-stream', fileName: 'Cortes.dxf' }, prospect: { name: 'Ing. Pérez' }, at: new Date('2026-11-20T15:00:00.000Z') });
    // Act / Assert
    await request(app).get(officePdfPath(plan.chatId, old.seq)).set(asUser(() => jose)).expect(200);
    expect(service.officePdfOf).toHaveBeenCalledWith({ url: '/media/bot/cortes.dxf', fileName: 'Cortes.dxf', mime: 'application/octet-stream', sizeBytes: undefined });
  });

  it('an app\'s `files` gallery never holds a document: only photos and videos go there', async () => {
    // Arrange
    const token = await installDali();
    await request(app).put(`/api/bots/whatsapp/${encodeURIComponent(GROUP)}`).set(asBot(token)).send({ title: 'OBRA AUCALLAMA', is_group: true }).expect(201);
    // Act
    const refused = await request(app).post('/api/bots/messages').set(asBot(token)).send({ whatsapp: GROUP, files: [{ url: 'https://lila.constroad.com/files/plano.dwg', mime: 'application/octet-stream' }], as_contact: { name: 'Ing. Pérez' }, idempotency_key: 'wamid.gallery' });
    // Assert
    expect(refused.status).toBe(400);
  });
});

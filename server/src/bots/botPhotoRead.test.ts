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
import { configureFormFiles, FormFileModel } from './botForms.js';

/** The photo of a voucher or a tape, read by agentes and confirmed by the person (José 16/12). */
let mongo: MongoMemoryServer;
let hook: Server;
let hookUrl = '';
const app = buildApp({});
const received: { type: string; data: Record<string, unknown> }[] = [];
type Reply = { status: number; body: unknown };
/** One answer for every kind, or one per kind. */
let reply: Reply | ((kind: string) => Reply) = { status: 200, body: {} };
const stored = new Map<string, Buffer>();
let ana: Types.ObjectId;
let spaceId: Types.ObjectId;
let installationId: Types.ObjectId;

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const PDF = Buffer.from('%PDF-1.4\nQA\n%%EOF');
const photos = { type: 'array', 'x-input': 'photo', minItems: 1 };
const payment = (extra = {}) => ({ id: 'registrar_pago', title: 'Pago', schema: { type: 'object', properties: { voucherUrl: { type: 'string', 'x-input': 'photo', 'x-gallery': true, ...extra }, monto: { type: 'number' }, fecha: { type: 'string', format: 'date' } }, required: ['voucherUrl', 'monto', 'fecha'] } });
const expense = () => ({ id: 'registrar_gasto', title: 'Gasto', schema: { type: 'object', properties: { monto: { type: 'number' }, descripcion: { type: 'string' }, fotos: { ...photos, items: { type: 'string', format: 'uri' }, maxItems: 6 } }, required: ['monto', 'descripcion', 'fotos'] } });
const serviceExpense = () => ({ id: 'registrar_gasto_de_servicio', title: 'Gasto de servicio', schema: { type: 'object', properties: { monto: { type: 'number' }, descripcion: { type: 'string' }, fotos: { ...photos, items: { type: 'string', format: 'uri' }, maxItems: 6 } }, required: ['monto', 'descripcion', 'fotos'] } });
const tank = { id: 'registrar_medida_tanque', title: 'Tanque', schema: { type: 'object', properties: { nivelCm: { type: 'number', minimum: 0, maximum: 200 }, fotos: photos }, required: ['nivelCm', 'fotos'] } };

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_photo_read'));
  hook = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received.push({ type: String(req.headers['x-lilachat-event']), data: JSON.parse(body).data });
      const answer = typeof reply === 'function' ? reply(String(JSON.parse(body).data.kind)) : reply;
      res.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer.body));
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
  reply = { status: 200, body: {} };
  await Promise.all([UserModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, BotCommandRunModel, FormFileModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  ana = (await UserModel.create({ phone: '51987654321', name: 'Ana' }))._id;
  spaceId = (await WorkspaceModel.create({ name: 'QA', ownerId: ana, joinCode: 'QAQA-7K3P' }))._id;
  await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: ana, phone: '51987654321', role: 'member', status: 'active' });
  const bot = await BotAppModel.create({ clientId: 'lca_qa', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://qa.example.com/v'], webhookUrl: hookUrl, commands: [] });
  installationId = (await BotInstallationModel.create({ appId: bot._id, workspaceId: spaceId, botUserId: new Types.ObjectId(), tokenHash: 'hash', signingSecret: 'qa', installedBy: ana }))._id;
});

const as = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: 'd', email: 'x' })}` });
const open = async (form: object) => String((await BotCommandRunModel.create({ installationId, workspaceId: spaceId, userId: ana, command: 'x', responses: 0, form, expiresAt: new Date(Date.now() + 60_000) }))._id);
const at = (commandId: string, what: string) => `/api/workspaces/${spaceId}/commands/${commandId}/${what}`;
const send = (commandId: string, bytes = JPEG, type = 'image/jpeg', filename = 'foto.jpg') => request(app).post(at(commandId, 'files')).set(as(ana)).attach('file', bytes, { filename, contentType: type });
const read = (commandId: string, fileId: unknown, who = ana) => request(app).post(at(commandId, 'read')).set(as(who)).send({ fileId });

describe('reading the photo of a form', () => {
  it('a voucher goes to agentes as a signed file and comes back as a clean proposal', async () => {
    const commandId = await open(payment());
    const { fileId } = (await send(commandId).expect(201)).body;
    reply = { status: 200, body: { amount: 4500, date: '2026-12-16', method: 'Yape', operation: null, secret: 'no' } };
    const answer = await read(commandId, fileId).expect(200);
    expect(answer.body).toEqual({ reading: { kind: 'voucher', voucher: { amount: 4500, date: '2026-12-16', method: 'Yape' } } });
    expect(received[0]).toMatchObject({ type: 'photo.read.requested', data: { kind: 'voucher', file: { mime: 'image/jpeg' }, user: { id: String(ana) } } });
    const file = new URL(String((received[0]!.data.file as { url: string }).url));
    await request(app).get(file.pathname).expect(200);
  });

  it.each([
    ['whole', { amount: 4500.5, currency: 'PEN', date: '2026-12-15', method: 'Yape', operation: '0738346', reason: null }, { amount: 4500.5, date: '2026-12-15', method: 'Yape', reference: '0738346' }],
    ['only the amount and the date', { amount: 1, currency: 'PEN', date: '2026-12-16', method: null, operation: null, reason: null }, { amount: 1, date: '2026-12-16' }],
    ['only the operation', { amount: null, currency: null, date: null, method: null, operation: '0738346', reason: null }, { reference: '0738346' }],
    ['dollars', { amount: 1200, currency: 'USD', date: '2026-12-16', method: 'transferencia', operation: null, reason: null }, { dollars: true, date: '2026-12-16', method: 'Transferencia' }],
  ])('a voucher as agentes answers it (%s): what came is proposed, field by field', async (_case, body, voucher) => {
    const commandId = await open(payment());
    const { fileId } = (await send(commandId)).body;
    reply = { status: 200, body };
    expect((await read(commandId, fileId).expect(200)).body).toEqual({ reading: { kind: 'voucher', voucher } });
  });

  it('a dipstick: the centimeters, and none when they do not fit the tank', async () => {
    const commandId = await open(tank);
    const { fileId } = (await send(commandId)).body;
    reply = { status: 200, body: { level_cm: 112, reason: null } };
    expect((await read(commandId, fileId).expect(200)).body).toEqual({ reading: { kind: 'tape', levelCm: 112 } });
    reply = { status: 200, body: { level_cm: 900 } };
    expect((await read(commandId, fileId).expect(200)).body).toEqual({ reading: null });
  });

  it.each([[200, { amount: null, reason: 'unavailable' }], [400, { error: 'kind' }], [500, {}]])('off, unknown or broken (%i) is no reading, never an error on screen', async (status, body) => {
    const commandId = await open(payment());
    const { fileId } = (await send(commandId)).body;
    reply = { status, body };
    expect((await read(commandId, fileId).expect(200)).body).toEqual({ reading: null });
  });

  describe('the comprobante of an expense (Cuenta, 18/12)', () => {
    const INVOICE = { amount: 371.69, currency: 'PEN', date: '2026-12-17', payee: 'OPERGESAC', document: 'F002-0008916', description: 'Diesel B5 S50 · 17.393 GLL', reason: null };
    const NOT_A_PAYMENT = { amount: null, currency: null, date: null, method: null, operation: null, reason: 'not_voucher' };
    const asked = () => received.map((one) => one.data.kind).sort();

    it('an invoice is read as a receipt: the total, the day it was issued and what was bought', async () => {
      const commandId = await open(expense());
      const { fileId } = (await send(commandId).expect(201)).body;
      reply = (kind) => ({ status: 200, body: kind === 'expense' ? INVOICE : NOT_A_PAYMENT });
      expect((await read(commandId, fileId).expect(200)).body).toEqual({ reading: { kind: 'voucher', voucher: { amount: 371.69, date: '2026-12-17', description: 'Diesel B5 S50 17.393 GLL', supplier: 'OPERGESAC · F002-0008916' } } });
      expect(asked()).toEqual(['expense', 'voucher']);
    });
    it('the expense of a service (Finanzas of the service) reads its receipt the same way', async () => {
      const commandId = await open(serviceExpense());
      const { fileId } = (await send(commandId).expect(201)).body;
      reply = (kind) => ({ status: 200, body: kind === 'expense' ? INVOICE : NOT_A_PAYMENT });
      expect((await read(commandId, fileId).expect(200)).body.reading.voucher).toMatchObject({ amount: 371.69, supplier: 'OPERGESAC · F002-0008916' });
      expect(asked()).toEqual(['expense', 'voucher']);
    });
    it('a transfer slip, which is no receipt, still gives its amount, method and operation', async () => {
      const commandId = await open(expense());
      const { fileId } = (await send(commandId).expect(201)).body;
      reply = (kind) => ({ status: 200, body: kind === 'expense' ? { amount: null, date: null, description: null, reason: 'not_receipt' } : { amount: 180, currency: 'PEN', date: '2026-12-18', method: 'efectivo', operation: null, reason: null } });
      expect((await read(commandId, fileId).expect(200)).body).toEqual({ reading: { kind: 'voucher', voucher: { amount: 180, date: '2026-12-18', method: 'Efectivo' } } });
    });
    it('the receipt wins in what it read and the slip fills what it did not', async () => {
      const commandId = await open(expense());
      const { fileId } = (await send(commandId).expect(201)).body;
      reply = (kind) => ({ status: 200, body: kind === 'expense' ? { amount: 371.69, date: null, description: 'Diesel', reason: null } : { amount: 372, currency: 'PEN', date: '2026-12-18', method: 'Yape', operation: '00123', reason: null } });
      expect((await read(commandId, fileId).expect(200)).body).toEqual({ reading: { kind: 'voucher', voucher: { amount: 371.69, date: '2026-12-18', method: 'Yape', reference: '00123', description: 'Diesel' } } });
    });
    it('the old reader alone still works while the receipt one is off or fails', async () => {
      const commandId = await open(expense());
      const { fileId } = (await send(commandId).expect(201)).body;
      reply = (kind) => (kind === 'expense' ? { status: 500, body: {} } : { status: 200, body: { amount: 180, currency: 'PEN', date: '2026-12-18', method: null, operation: null, reason: null } });
      expect((await read(commandId, fileId).expect(200)).body).toEqual({ reading: { kind: 'voucher', voucher: { amount: 180, date: '2026-12-18' } } });
    });
    it('neither reads it: no reading, never an error on screen', async () => {
      const commandId = await open(expense());
      const { fileId } = (await send(commandId).expect(201)).body;
      reply = { status: 200, body: { amount: null, date: null, reason: 'unreadable' } };
      expect((await read(commandId, fileId).expect(200)).body).toEqual({ reading: null });
    });
    it('a payment is still read as a voucher only, and a tape as a tape', async () => {
      const commandId = await open(payment());
      const { fileId } = (await send(commandId).expect(201)).body;
      await read(commandId, fileId).expect(200);
      expect(asked()).toEqual(['voucher']);
    });
  });
  it('an expense form with no photo field has nothing to read', async () => {
    const commandId = await open({ id: 'registrar_gasto', title: 'Gasto', schema: { type: 'object', properties: { monto: { type: 'number' } }, required: ['monto'] } });
    await read(commandId, 'x').expect(409);
    expect(received).toEqual([]);
  });

  it('only the photo of this form, only by who opened it, only in the forms that read one', async () => {
    const commandId = await open(payment());
    const other = await open(payment());
    const { fileId } = (await send(other)).body;
    await read(commandId, fileId).expect(404);
    await read(commandId, 'x').expect(404);
    await read(other, fileId, new Types.ObjectId()).expect(404);
    const plain = await open({ ...payment(), id: 'registrar_horometro' });
    await read(plain, (await send(plain)).body.fileId).expect(409);
    expect(received).toEqual([]);
  });
});

describe('a voucher in PDF', () => {
  it('goes as it came where the form takes one', async () => {
    const commandId = await open(payment({ 'x-accept': ['image', 'pdf'] }));
    const { fileId } = (await send(commandId, PDF, 'application/pdf', 'voucher.pdf').expect(201)).body;
    await read(commandId, fileId).expect(200);
    const file = await request(app).get(new URL(String((received[0]!.data.file as { url: string }).url)).pathname).expect(200);
    expect(file.headers['content-type']).toContain('application/pdf');
    expect(Buffer.compare(file.body as Buffer, PDF)).toBe(0);
  });
  it('over 10 MB says why and what to do, when the phone did not know its size; a photo says it as a photo', async () => {
    const commandId = await open(payment({ 'x-accept': ['image', 'pdf'] }));
    const heavy = Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]);
    expect((await send(commandId, heavy, 'application/pdf', 'voucher.pdf').expect(413)).body.message).toBe('El PDF pesa más de 10 MB. Elige uno más liviano.');
    expect((await send(commandId, heavy).expect(413)).body.message).toBe('La foto pesa más de 10 MB. Elige una más liviana.');
    await send(commandId, PDF, 'application/pdf', 'voucher.pdf').expect(201);
  });
  it('is refused by a form that only takes pictures, and so is a file that only says it is a PDF', async () => {
    await send(await open(payment()), PDF, 'application/pdf', 'voucher.pdf').expect(400);
    await send(await open(payment({ 'x-accept': ['image', 'pdf'] })), Buffer.from('<html>'), 'application/pdf', 'x.pdf').expect(400);
  });
});

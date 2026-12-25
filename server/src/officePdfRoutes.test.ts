import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from './testMongo.js';
import { UserModel } from './models.js';
import { ChatModel, MessageModel } from './chatModels.js';
import { signSession } from './sessions.js';
import type { MediaUploader } from './mediaClient.js';
import type { OfficePdfOutcome } from './officePdf/officePdfService.js';

const service = vi.hoisted(() => ({ officePdfOf: vi.fn(), hasCachedPdf: vi.fn() }));
vi.mock('./officePdf/officePdfService.js', () => service);
const { buildOfficePdfRouter, resetOfficePdfLimits } = await import('./officePdfRoutes.js');

/** José 25/12: a chat's Word or Excel opens as a PDF and can be posted in the chat as one, only by its members. */
let mongo: MongoMemoryServer;
let work: string;
let pdfPath: string;
let me: Types.ObjectId;
let stranger: Types.ObjectId;
let chatId: Types.ObjectId;
const PDF = '%PDF-1.4 converted';
const uploads: string[] = [];
const uploader: MediaUploader = {
  async upload() { throw new Error('a converted PDF goes from its file, never read whole'); },
  async uploadFile(params) {
    uploads.push(params.fileName);
    return { ok: true, media: { url: `/media/chat/${params.fileName}`, storageName: params.fileName, sizeBytes: params.sizeBytes, pages: 1 } };
  },
};
const app = express().use(express.json()).use('/api/chats', buildOfficePdfRouter(uploader, 50));
const as = (userId: () => Types.ObjectId) => ({ get Authorization() { return `Bearer ${signSession({ userId: String(userId()), deviceId: 'd', email: 'x' })}`; } });
const ready = (): OfficePdfOutcome => ({ ok: true, path: pdfPath });
const pdfOf = (seq: number, chat = chatId) => `/api/chats/${chat}/files/${seq}/pdf`;

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_office_pdf'));
  work = await mkdtemp(path.join(os.tmpdir(), 'office-route-'));
  pdfPath = path.join(work, 'converted.pdf');
  await writeFile(pdfPath, PDF);
});
afterAll(async () => {
  await rm(work, { recursive: true, force: true });
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  resetOfficePdfLimits();
  uploads.length = 0;
  service.officePdfOf.mockReset().mockImplementation(async () => ready());
  service.hasCachedPdf.mockReset().mockResolvedValue(false);
  await Promise.all([UserModel.deleteMany({}), ChatModel.deleteMany({}), MessageModel.deleteMany({})]);
  [me, stranger] = (await UserModel.create([{ phone: '902049935', name: 'José' }, { phone: '987654321', name: 'Ana' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId];
  chatId = (await ChatModel.create({ kind: 'group', name: 'Obra', members: [{ userId: me, role: 'admin' }], lastSeq: 4 }))._id;
  await MessageModel.create([
    { chatId, seq: 1, senderId: me, clientKey: 'w1', kind: 'file', media: { url: '/media/chat/informe.docx', mime: 'application/octet-stream', fileName: 'Informe final.docx', sizeBytes: 900 } },
    { chatId, seq: 2, senderId: me, clientKey: 'p2', kind: 'file', media: { url: '/media/chat/plano.pdf', mime: 'application/pdf', fileName: 'plano.pdf', sizeBytes: 10 } },
    { chatId, seq: 3, senderId: me, clientKey: 'x3', kind: 'file', deletedAt: new Date(), media: { url: '/media/chat/borrado.xlsx', fileName: 'borrado.xlsx' } },
    { chatId, seq: 4, senderId: me, clientKey: 'x4', kind: 'file', hiloDe: 1, media: { url: '/media/chat/metrado.xlsx', fileName: 'Metrado.xlsx' } },
  ]);
});

describe('GET /api/chats/:chatId/files/:seq/pdf', () => {
  it('a member gets the document as a PDF, named after it', async () => {
    // Act
    const response = await request(app).get(pdfOf(1)).set(as(() => me)).buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    }).expect(200);
    // Assert
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toBe(`inline; filename*=UTF-8''${encodeURIComponent('Informe final.pdf')}`);
    expect((response.body as Buffer).toString()).toBe(PDF);
    expect(service.officePdfOf).toHaveBeenCalledWith({ url: '/media/chat/informe.docx', fileName: 'Informe final.docx', mime: 'application/octet-stream', sizeBytes: 900 });
  });

  it('nobody outside the chat, nothing that is not an office document and nothing deleted', async () => {
    // Act / Assert
    await request(app).get(pdfOf(1)).set(as(() => stranger)).expect(404);
    await request(app).get(pdfOf(2)).set(as(() => me)).expect(404);
    await request(app).get(pdfOf(3)).set(as(() => me)).expect(404);
    await request(app).get(pdfOf(99)).set(as(() => me)).expect(404);
    await request(app).get(pdfOf(1, new Types.ObjectId())).set(as(() => me)).expect(404);
    await request(app).get(pdfOf(1)).expect(401);
    expect(service.officePdfOf).not.toHaveBeenCalled();
  });

  it('a secret chat is never converted', async () => {
    // Arrange
    await ChatModel.updateOne({ _id: chatId }, { encrypted: true });
    // Act / Assert
    await request(app).get(pdfOf(1)).set(as(() => me)).expect(404);
  });

  it('while it converts it answers 202 and says when to ask again', async () => {
    // Arrange
    service.officePdfOf.mockImplementation(() => new Promise(() => undefined));
    // Act
    const response = await request(app).get(pdfOf(1)).set(as(() => me)).expect(202);
    // Assert
    expect(response.headers['retry-after']).toBe('2');
  });

  it('passes on why it could not be converted', async () => {
    // Arrange
    service.officePdfOf.mockResolvedValue({ ok: false, status: 422, message: 'No se pudo convertir este documento. Ábrelo con otra app.' });
    // Act
    const response = await request(app).get(pdfOf(1)).set(as(() => me)).expect(422);
    // Assert
    expect(response.body.message).toMatch(/Ábrelo con otra app/);
  });

  it('ten new conversions a minute per person; a copy already made is always served', async () => {
    // Act
    for (let index = 0; index < 10; index += 1) await request(app).get(pdfOf(1)).set(as(() => me)).expect(200);
    await request(app).get(pdfOf(1)).set(as(() => me)).expect(429);
    service.hasCachedPdf.mockResolvedValue(true);
    // Assert
    await request(app).get(pdfOf(1)).set(as(() => me)).expect(200);
  });
});

describe('POST /api/chats/:chatId/files/:seq/pdf', () => {
  it('posts the PDF in the chat as a reply to the document, from whoever asked', async () => {
    // Act
    const response = await request(app).post(pdfOf(1)).set(as(() => me)).send({ clientKey: 'pdf-1' }).expect(201);
    // Assert
    expect(response.body.message).toEqual(expect.objectContaining({ replyToSeq: 1, senderId: String(me), media: expect.objectContaining({ fileName: 'Informe final.pdf', mime: 'application/pdf' }) }));
    expect(uploads).toEqual(['Informe final.pdf']);
  });

  it('a document in a thread gets its PDF in the same thread', async () => {
    // Act
    const response = await request(app).post(pdfOf(4)).set(as(() => me)).send({ clientKey: 'pdf-4' }).expect(201);
    // Assert
    expect(response.body.message).toEqual(expect.objectContaining({ hiloDe: 1, replyToSeq: 4 }));
  });

  it('the same tap sent twice posts one PDF', async () => {
    // Act
    await request(app).post(pdfOf(1)).set(as(() => me)).send({ clientKey: 'pdf-1' }).expect(201);
    const again = await request(app).post(pdfOf(1)).set(as(() => me)).send({ clientKey: 'pdf-1' }).expect(200);
    // Assert
    expect(again.body.duplicate).toBe(true);
    expect(await MessageModel.countDocuments({ chatId, 'media.mime': 'application/pdf', replyToSeq: 1 })).toBe(1);
  });

  it('needs its key, and a stranger cannot post in the chat', async () => {
    // Act / Assert
    await request(app).post(pdfOf(1)).set(as(() => me)).send({}).expect(400);
    await request(app).post(pdfOf(1)).set(as(() => stranger)).send({ clientKey: 'k' }).expect(404);
    expect(uploads).toEqual([]);
  });

  it('a failed conversion posts nothing', async () => {
    // Arrange
    service.officePdfOf.mockResolvedValue({ ok: false, status: 413, message: 'Ese documento pesa 30 MB y el máximo para convertir es 25 MB.' });
    // Act
    await request(app).post(pdfOf(1)).set(as(() => me)).send({ clientKey: 'pdf-x' }).expect(413);
    // Assert
    expect(uploads).toEqual([]);
  });
});

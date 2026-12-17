import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { MAX_UPLOAD_BYTES, sealedMediaSize } from '@lilachat/shared';
import { startTestMongo } from './testMongo.js';
import { buildApp } from './app.js';
import { UserModel } from './models.js';
import { ChatModel, MessageModel } from './chatModels.js';
import { signSession } from './sessions.js';
import type { FileUpload } from './mediaClient.js';

/**
 * José 30/11: Aracely's 90 MB video was refused in an individual chat. Chat files now go up in
 * resumable pieces (`@tus/server`) with one ceiling, `MAX_UPLOAD_BYTES`, and a finished upload
 * becomes the message streamed from disk, never read whole.
 */
let mongo: MongoMemoryServer;
let directory: string;
let app: ReturnType<typeof buildApp>;
const streamed: FileUpload[] = [];
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4e00000000049454e44ae426082', 'hex');
let ana: Types.ObjectId;
let beto: Types.ObjectId;
let direct: Types.ObjectId;
const sessionOf = (userId: () => Types.ObjectId) => ({ get Authorization() { return `Bearer ${signSession({ userId: String(userId()), deviceId: 'd', email: 'x' })}`; } });
const asAna = sessionOf(() => ana);
const asBeto = sessionOf(() => beto);
const b64 = (value: string) => Buffer.from(value).toString('base64');
const metadataOf = (fields: Record<string, string>) => Object.entries(fields).map(([key, value]) => `${key} ${b64(value)}`).join(',');

function create(size: number, fields: Record<string, string> = {}, as: { Authorization: string } = asAna) {
  return request(app).post('/api/media/tus').set(as).set('Tus-Resumable', '1.0.0').set('Upload-Length', String(size)).set('Upload-Metadata', metadataOf({ chatId: String(direct), clientKey: 'k1', ...fields }));
}

async function uploadWhole(bytes: Buffer, clientKey = 'k1'): Promise<string> {
  const created = await create(bytes.length, { clientKey }).expect(201);
  const location = created.headers.location as string;
  await request(app).patch(location).set(asAna).set('Tus-Resumable', '1.0.0').set('Upload-Offset', '0').set('Content-Type', 'application/offset+octet-stream').send(bytes).expect(204);
  return location.split('/').pop()!;
}

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_media_tus'));
  directory = await mkdtemp(path.join(tmpdir(), 'lilachat-tus-'));
  app = buildApp({
    uploadDirectory: directory,
    mediaUploader: {
      async upload(params) {
        return { ok: true, media: { url: `/media/${params.fileName}`, storageName: `st-${params.fileName}`, sizeBytes: params.bytes.length } };
      },
      async uploadFile(params) {
        streamed.push(params);
        return { ok: true, media: { url: `/media/${params.fileName}`, storageName: `st-${params.fileName}`, sizeBytes: params.sizeBytes } };
      },
    },
  });
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
  await rm(directory, { recursive: true, force: true });
});
beforeEach(async () => {
  streamed.length = 0;
  await Promise.all([UserModel.deleteMany({}), ChatModel.deleteMany({}), MessageModel.deleteMany({})]);
  const [anaUser, betoUser, aracely] = await UserModel.create([{ phone: '987654321', name: 'Ana' }, { phone: '987654322', name: 'Beto' }, { phone: '987654323', name: 'Aracely' }]);
  [ana, beto] = [anaUser!._id as Types.ObjectId, betoUser!._id as Types.ObjectId];
  direct = (await ChatModel.create({ kind: 'direct', members: [{ userId: ana, role: 'member' }, { userId: aracely!._id, role: 'member' }], lastSeq: 0 }))._id as Types.ObjectId;
});

describe('creating a resumable upload', () => {
  it("accepts Aracely's 90 MB video, a 600 MB file and the ceiling itself in an individual chat", async () => {
    for (const size of [94_500_000, 600 * 1024 * 1024, MAX_UPLOAD_BYTES]) {
      const created = await create(size).expect(201);
      expect(created.headers.location).toMatch(/^\/api\/media\/tus\/[a-f0-9]{32}$/);
    }
  });

  it('refuses one byte over the ceiling with a clear message, before anything is stored', async () => {
    const before = await readdir(directory);

    const refused = await create(MAX_UPLOAD_BYTES + 1).expect(413);

    expect(refused.body.message).toBe('Ese archivo pesa 1.0 GB y el máximo por archivo es 1.0 GB.');
    expect(await readdir(directory)).toEqual(before);
  });

  it('lets a sealed file of a secret chat be its tags bigger, and no more', async () => {
    await create(sealedMediaSize(MAX_UPLOAD_BYTES), { sealed: '1' }).expect(201);
    await create(sealedMediaSize(MAX_UPLOAD_BYTES) + 1, { sealed: '1' }).expect(413);
  });

  it('needs a session, a size and a chat the person is in', async () => {
    await request(app).post('/api/media/tus').set('Tus-Resumable', '1.0.0').set('Upload-Length', '10').expect(401);
    await request(app).post('/api/media/tus').set(asAna).set('Tus-Resumable', '1.0.0').set('Upload-Metadata', metadataOf({ chatId: String(direct), clientKey: 'k1' })).expect(400);
    const outsider = await create(10, {}, asBeto).expect(403);
    expect(outsider.body.message).toBe('No eres parte de este chat.');
  });
});

describe('a finished upload becomes the message', () => {
  it('streams the file from disk to storage, creates the message and removes the pieces', async () => {
    const uploadId = await uploadWhole(PNG);

    const done = await request(app).post('/api/media/complete').set(asAna).send({ uploadId, chatId: String(direct), clientKey: 'k1', fileName: 'Ríos.png', mimeType: 'image/png', caption: ' obra ', width: '1', height: '1' }).expect(201);

    expect(done.body.message).toMatchObject({ kind: 'image', body: 'obra', clientKey: 'k1' });
    expect(streamed).toHaveLength(1);
    expect(streamed[0]).toMatchObject({ fileName: 'Ríos.png', mimeType: 'image/png', sizeBytes: PNG.length, kind: 'image' });
    expect(await readdir(directory)).not.toContain(uploadId);
  });

  it('a repeated complete answers the same message, and an unknown upload asks to send again', async () => {
    const uploadId = await uploadWhole(PNG);
    const fields = { uploadId, chatId: String(direct), clientKey: 'k1', fileName: 'a.png', mimeType: 'image/png' };
    await request(app).post('/api/media/complete').set(asAna).send(fields).expect(201);

    const again = await request(app).post('/api/media/complete').set(asAna).send(fields).expect(200);
    expect(again.body.duplicate).toBe(true);

    const lost = await request(app).post('/api/media/complete').set(asAna).send({ ...fields, clientKey: 'k2', uploadId: 'f'.repeat(32) }).expect(410);
    expect(lost.body.message).toBe('La subida ya no está en el servidor. Se envía de nuevo.');
    expect(await MessageModel.countDocuments({ chatId: direct })).toBe(1);
  });

  it('nobody else can see, extend or use the upload of another person', async () => {
    const created = await create(PNG.length).expect(201);
    const location = created.headers.location as string;

    await request(app).head(location).set(asBeto).set('Tus-Resumable', '1.0.0').expect(404);
    await request(app).patch(location).set(asBeto).set('Tus-Resumable', '1.0.0').set('Upload-Offset', '0').set('Content-Type', 'application/offset+octet-stream').send(PNG).expect(404);
    const head = await request(app).head(location).set(asAna).set('Tus-Resumable', '1.0.0').expect(200);
    expect(head.headers['upload-offset']).toBe('0');
  });

  it('an upload called off half way leaves the server; only its owner may take it away (17/12)', async () => {
    const location = (await create(PNG.length).expect(201)).headers.location as string;
    await request(app).delete(location).set(asBeto).set('Tus-Resumable', '1.0.0').expect(404);
    await request(app).delete(location).set(asAna).set('Tus-Resumable', '1.0.0').expect(204);
    await request(app).head(location).set(asAna).set('Tus-Resumable', '1.0.0').expect(404);
    expect((await readdir(directory)).filter((name) => location.endsWith(name))).toEqual([]);
  });

  it('an unfinished upload is not a message', async () => {
    const created = await create(PNG.length * 2).expect(201);
    const uploadId = (created.headers.location as string).split('/').pop();
    await request(app).patch(created.headers.location as string).set(asAna).set('Tus-Resumable', '1.0.0').set('Upload-Offset', '0').set('Content-Type', 'application/offset+octet-stream').send(PNG).expect(204);

    await request(app).post('/api/media/complete').set(asAna).send({ uploadId, chatId: String(direct), clientKey: 'k1', fileName: 'a.png', mimeType: 'image/png' }).expect(410);
    expect(await MessageModel.countDocuments({ chatId: direct })).toBe(0);
  });
});

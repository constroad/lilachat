import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { MessageModel, type Message } from '../chatModels.js';
import { MEDIA_PREFIX } from '../mediaDisk.js';
import { configureFormFiles } from './botForms.js';
import { signedMessageThumbnailUrl, verifyFileToken } from './botFiles.js';
import { configureMessageThumbnails } from './botFileThumbnails.js';
import { filesOf } from './botTriggers.js';

/**
 * A PDF voucher's page 1 as a photo for the app (José, 01/12: Lila attaches it to the expense, Portal only takes
 * `image/*` from a signed `/api/bots/files/` address).
 */
let mongo: MongoMemoryServer;
let root = '';
let drawn = 0;
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PDF = Buffer.from('%PDF-1.4 voucher');
const stored = new Map<string, Buffer>();
const app = buildApp();
const SIXTEEN_MINUTES_MS = 16 * 60_000;
const pdfMedia = (extra: Partial<NonNullable<Message['media']>> = {}) => ({ mediaId: 'st-1', url: '/files/voucher.pdf', mime: 'application/pdf', fileName: 'voucher.pdf', sizeBytes: 16, ...extra });
const sent = async (media: Message['media'], kind: Message['kind'] = 'file') =>
  (await MessageModel.create({ chatId: new Types.ObjectId(), seq: 1, senderId: new Types.ObjectId(), clientKey: `k-${Date.now()}-${Math.random()}`, kind, media })).toObject();
const pathOf = (address: string) => new URL(address).pathname;
const drawJpeg = async (_pdf: string, thumb: string) => {
  drawn += 1;
  await writeFile(thumb, JPEG);
  return { made: true as const, pages: 2 };
};

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_bot_file_thumbnails'));
  root = await mkdtemp(path.join(tmpdir(), 'thumbs-test-'));
  configureFormFiles({ read: async (url) => stored.get(url) ?? (url.startsWith(MEDIA_PREFIX) ? readFile(path.join(root, url.slice(MEDIA_PREFIX.length))).catch(() => null) : null) });
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  drawn = 0;
  stored.clear();
  configureMessageThumbnails({ root: () => root, make: drawJpeg });
  await MessageModel.deleteMany({});
});

describe('the page-1 address of a PDF sent to the app', () => {
  it('a PDF goes with thumbnail_url under /api/bots/files/; a photo, an audio or another document does not', () => {
    // Arrange
    const id = new Types.ObjectId();
    // Act
    const [pdf] = filesOf({ _id: id, kind: 'file', media: pdfMedia() });
    const [byName] = filesOf({ _id: id, kind: 'file', media: pdfMedia({ mime: 'application/octet-stream', fileName: 'Voucher.PDF' }) });
    const [photo] = filesOf({ _id: id, kind: 'image', media: pdfMedia({ mime: 'image/jpeg', fileName: 'v.jpg' }) });
    const [sheet] = filesOf({ _id: id, kind: 'file', media: pdfMedia({ mime: 'application/vnd.ms-excel', fileName: 'v.xls' }) });
    // Assert
    expect(pdf!.thumbnail_url).toMatch(/^https:\/\/lilachat\.constroad\.com\/api\/bots\/files\/[\w-]+\.[\w-]+$/);
    expect(pdf!.thumbnail_url).not.toBe(pdf!.url);
    expect(byName!.thumbnail_url).toEqual(expect.any(String));
    expect(photo).not.toHaveProperty('thumbnail_url');
    expect(sheet).not.toHaveProperty('thumbnail_url');
  });

  it('the token points to the message thumbnail and dies in 15 minutes like any file address', () => {
    // Arrange
    const id = new Types.ObjectId();
    // Act
    const live = verifyFileToken(pathOf(signedMessageThumbnailUrl(id)).split('/').pop()!);
    const expired = verifyFileToken(pathOf(signedMessageThumbnailUrl(id, Date.now() - SIXTEEN_MINUTES_MS)).split('/').pop()!);
    // Assert
    expect(live).toEqual({ kind: 'thumbnail', id: String(id) });
    expect(expired).toEqual({ status: 410 });
  });

  it('serves the stored page 1 as image/jpeg without drawing it again', async () => {
    // Arrange
    const message = await sent(pdfMedia({ thumbUrl: '/media/thumbs/abc.jpg' }));
    stored.set('/media/thumbs/abc.jpg', JPEG);
    const [file] = filesOf(message);
    // Act
    const served = await request(app).get(pathOf(file!.thumbnail_url!)).expect(200);
    // Assert
    expect(served.headers['content-type']).toContain('image/jpeg');
    expect(Buffer.from(served.body as Buffer).equals(JPEG)).toBe(true);
    expect(drawn).toBe(0);
  });

  it('a PDF without its picture yet gets it drawn on demand once, and the message keeps it', async () => {
    // Arrange
    const message = await sent(pdfMedia());
    stored.set('/files/voucher.pdf', PDF);
    const [file] = filesOf(message);
    // Act
    const first = await request(app).get(pathOf(file!.thumbnail_url!)).expect(200);
    await request(app).get(pathOf(file!.thumbnail_url!)).expect(200);
    // Assert
    expect(first.headers['content-type']).toContain('image/jpeg');
    expect(drawn).toBe(1);
    const saved = await MessageModel.findById(message._id).lean();
    expect(saved?.media?.thumbUrl).toMatch(/^\/media\/thumbs\/[0-9a-f]{64}\.jpg$/);
    expect(saved?.media?.pages).toBe(2);
  });

  it('a PDF that cannot be drawn, a deleted message or a non-PDF: 404, never the PDF bytes', async () => {
    // Arrange
    configureMessageThumbnails({ make: async () => ({ made: false }) });
    const broken = await sent(pdfMedia());
    stored.set('/files/voucher.pdf', PDF);
    const deleted = await sent(pdfMedia({ thumbUrl: '/media/thumbs/abc.jpg' }));
    stored.set('/media/thumbs/abc.jpg', JPEG);
    await MessageModel.updateOne({ _id: deleted._id }, { $set: { deletedAt: new Date() } });
    const photo = await sent(pdfMedia({ mime: 'image/jpeg', fileName: 'v.jpg', url: '/files/v.jpg' }), 'image');
    stored.set('/files/v.jpg', JPEG);
    // Act + Assert
    await request(app).get(pathOf(signedMessageThumbnailUrl(broken._id))).expect(404);
    await request(app).get(pathOf(signedMessageThumbnailUrl(deleted._id))).expect(404);
    await request(app).get(pathOf(signedMessageThumbnailUrl(photo._id))).expect(404);
  });

  it('a forged or expired thumbnail address: 404 and 410', async () => {
    // Arrange
    const message = await sent(pdfMedia({ thumbUrl: '/media/thumbs/abc.jpg' }));
    stored.set('/media/thumbs/abc.jpg', JPEG);
    const token = pathOf(signedMessageThumbnailUrl(message._id)).split('/').pop()!;
    // Act + Assert
    await request(app).get(`/api/bots/files/${token.slice(0, -2)}xx`).expect(404);
    await request(app).get(pathOf(signedMessageThumbnailUrl(message._id, Date.now() - SIXTEEN_MINUTES_MS))).expect(410);
  });
});

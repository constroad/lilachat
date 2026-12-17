import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Disco } from './disco.js';
import { buildLocalUploader } from './localMediaUploader.js';
import { MEDIA_MARKER, ownMediaRelative } from './mediaDisk.js';
import { buildMediaServeRouter } from './mediaServeRoutes.js';
import { toAbsoluteMediaUrl } from './mediaClient.js';
import type { MediaUploader } from './mediaClient.js';

/**
 * Pending 82 (José, 23/10): Lilachat keeps its own media instead of uploading
 * to lila. Files land under CHAT_STORAGE_ROOT with the same layout lila used
 * (`apps/lilachat/<chatId>/…`), a hash in the name so the public URL cannot be
 * guessed, a 640 px thumbnail, and Range on the way out.
 */
let root: string;
let disk: Disco;
const CHAT = '6ad8b0cf30ce97957f4acc0c';
const fallback: MediaUploader = { upload: vi.fn(async () => ({ ok: true as const, media: { url: '/files/companies/constroad/apps/lilachat/x.jpg', sizeBytes: 3, storageName: 'x.jpg' } })) };

const png = () => sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: 120, g: 60, b: 200 } } }).png().toBuffer();
const appWith = (served: Disco) => express().use('/media', buildMediaServeRouter(() => served));

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'lilachat-medios-'));
  await writeFile(path.join(root, MEDIA_MARKER), '');
  disk = new Disco(root, { marca: MEDIA_MARKER });
  vi.mocked(fallback.upload).mockClear();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('own media storage (pending 82)', () => {
  it('a photo is stored with a hash in its name, gets a 640 px thumbnail, and its URL is ours', async () => {
    const bytes = await png();
    const outcome = await buildLocalUploader({ disk: () => disk, fallback }).upload({ chatId: CHAT, fileName: 'foto obra.png', mimeType: 'image/png', kind: 'image', bytes });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.media.url).toMatch(new RegExp(`^/media/apps/lilachat/${CHAT}/image-[0-9T-]+Z?_[0-9a-f]{16}\\.png$`));
    expect(await readFile(path.join(root, outcome.media.url.replace('/media/', '')))).toEqual(bytes);
    expect(outcome.media).toMatchObject({ thumbnailStatus: 'ready', sizeBytes: bytes.length });
    const thumb = await sharp(path.join(root, outcome.media.thumbnailUrl!.replace('/media/', ''))).metadata();
    expect(Math.max(thumb.width!, thumb.height!)).toBe(640);
    expect(fallback.upload).not.toHaveBeenCalled();
    // The photo's own shape (José via agentes 20/11: a bot's upload has no width/height sent by a
    // person's client, so the chat bubble cropped every one into a square). 1200×800 stays 3:2.
    expect(outcome.media.width! / outcome.media.height!).toBeCloseTo(1200 / 800, 2);
  });

  it('a video also gets its shape, from the thumbnail frame ffmpeg already drew', async () => {
    const frame = () => sharp({ create: { width: 640, height: 360, channels: 3, background: { r: 10, g: 10, b: 10 } } }).jpeg().toBuffer();
    const uploader = buildLocalUploader({ disk: () => disk, fallback, videoThumbnail: async (_video, thumb) => { await writeFile(thumb, await frame()); return true; } });
    const outcome = await uploader.upload({ chatId: CHAT, fileName: 'v.mp4', mimeType: 'video/mp4', kind: 'video', bytes: Buffer.from('not really a video') });
    expect(outcome).toMatchObject({ ok: true, media: { thumbnailStatus: 'ready', width: 640, height: 360 } });
  });

  it('a heavy video is stored as its light mp4 copy, with the copy\'s size (José 12/12: it took ages to play)', async () => {
    // Arrange: 5 MB «.mov» and an encoder that writes a 1 MB copy.
    const heavy = Buffer.alloc(5 * 1024 * 1024, 1);
    const uploader = buildLocalUploader({ disk: () => disk, fallback, videoThumbnail: async () => false, videoCompactor: async (_source, target) => { await writeFile(target, Buffer.alloc(1024 * 1024, 2)); return true; } });
    // Act
    const outcome = await uploader.upload({ chatId: CHAT, fileName: 'clip.mov', mimeType: 'video/quicktime', kind: 'video', bytes: heavy });
    // Assert
    if (!outcome.ok) throw new Error('upload failed');
    expect(outcome.media.url).toMatch(/\.mp4$/);
    expect(outcome.media.sizeBytes).toBe(1024 * 1024);
    expect((await readFile(path.join(root, ownMediaRelative(outcome.media.url)!))).length).toBe(1024 * 1024);
  });

  it('when the copy fails or is not lighter, the original stays as it came', async () => {
    const heavy = Buffer.alloc(5 * 1024 * 1024, 1);
    const failing = buildLocalUploader({ disk: () => disk, fallback, videoThumbnail: async () => false, videoCompactor: async () => false });
    const notLighter = buildLocalUploader({ disk: () => disk, fallback, videoThumbnail: async () => false, videoCompactor: async (_source, target) => { await writeFile(target, heavy); return true; } });
    for (const uploader of [failing, notLighter]) {
      const outcome = await uploader.upload({ chatId: CHAT, fileName: 'clip.mov', mimeType: 'video/quicktime', kind: 'video', bytes: heavy });
      if (!outcome.ok) throw new Error('upload failed');
      expect(outcome.media.url).toMatch(/\.mov$/);
      expect(outcome.media.sizeBytes).toBe(heavy.length);
    }
  });

  it('one that arrives light from the phone is not encoded again; its index moves to the front if it was last (José 17/12)', async () => {
    const box = (type: string, size: number) => { const bytes = Buffer.alloc(size, 1); bytes.writeUInt32BE(size, 0); bytes.write(type, 4, 'latin1'); return bytes; };
    const MB = 1024 * 1024;
    const ready = Buffer.concat([box('ftyp', 24), box('moov', 64), box('mdat', 5 * MB)]);
    const indexLast = Buffer.concat([box('ftyp', 24), box('mdat', 5 * MB), box('moov', 64)]);
    const videoCompactor = vi.fn(async () => true);
    const videoIndexer = vi.fn(async (_source: string, target: string) => { await writeFile(target, ready); return true; });
    const uploader = buildLocalUploader({ disk: () => disk, fallback, videoThumbnail: async () => false, videoCompactor, videoIndexer, videoFacts: async () => ({ codec: 'h264', width: 720, height: 1280, kbps: 2_100 }) });
    for (const bytes of [ready, indexLast]) {
      const outcome = await uploader.upload({ chatId: CHAT, fileName: 'clip.mp4', mimeType: 'video/mp4', kind: 'video', bytes });
      if (!outcome.ok) throw new Error('upload failed');
      expect((await readFile(path.join(root, ownMediaRelative(outcome.media.url)!))).equals(ready)).toBe(true);
    }
    expect(videoCompactor).not.toHaveBeenCalled();
    expect(videoIndexer).toHaveBeenCalledOnce();
  });

  it('without a thumbnail there is no shape to read: no width or height, not a false square', async () => {
    const uploader = buildLocalUploader({ disk: () => disk, fallback, videoThumbnail: async () => false });
    const outcome = await uploader.upload({ chatId: CHAT, fileName: 'v.mp4', mimeType: 'video/mp4', kind: 'video', bytes: Buffer.from('not really a video') });
    if (!outcome.ok) throw new Error('upload failed');
    expect(outcome.media.width).toBeUndefined();
    expect(outcome.media.height).toBeUndefined();
  });

  it('a PDF gets its first page as the thumbnail and its page count (José 17/11, like WhatsApp)', async () => {
    const uploader = buildLocalUploader({ disk: () => disk, fallback, pdfThumbnail: async (_pdf, thumb) => { await writeFile(thumb, 'jpg'); return { made: true, pages: 3 }; } });
    const outcome = await uploader.upload({ chatId: CHAT, fileName: 'Cotizacion-103.pdf', mimeType: 'application/pdf', kind: 'file', bytes: Buffer.from('%PDF-1.4') });
    expect(outcome).toMatchObject({ ok: true, media: { thumbnailStatus: 'ready', pages: 3, thumbnailUrl: expect.stringMatching(/^\/media\/thumbs\/[0-9a-f]+\.jpg$/) } });
    const other = await uploader.upload({ chatId: CHAT, fileName: 'metrado.kml', mimeType: 'application/octet-stream', kind: 'file', bytes: Buffer.from('<kml/>') });
    expect(other).toMatchObject({ ok: true, media: { thumbnailStatus: 'unsupported' } });
    if (other.ok) expect(other.media.pages).toBeUndefined();
  });

  it('a video gets its thumbnail when it can, and says «unsupported» when it cannot, without failing', async () => {
    const uploader = buildLocalUploader({ disk: () => disk, fallback, videoThumbnail: async () => false });
    const outcome = await uploader.upload({ chatId: CHAT, fileName: 'v.mp4', mimeType: 'video/mp4', kind: 'video', bytes: Buffer.from('not really a video') });
    expect(outcome).toMatchObject({ ok: true, media: { thumbnailStatus: 'unsupported' } });
    if (outcome.ok) expect(outcome.media.streamUrl).toBe(outcome.media.url);
  });

  it('while the root has no marker, uploads keep going to lila: nobody loses a photo during the move', async () => {
    await rm(path.join(root, MEDIA_MARKER));
    const outcome = await buildLocalUploader({ disk: () => disk, fallback }).upload({ chatId: CHAT, fileName: 'a.jpg', mimeType: 'image/jpeg', kind: 'image', bytes: Buffer.from('abc') });
    expect(fallback.upload).toHaveBeenCalledTimes(1);
    expect(outcome).toMatchObject({ ok: true, media: { url: '/files/companies/constroad/apps/lilachat/x.jpg' } });
  });

  it('serves the file with Range and a long cache, and never walks out of the root', async () => {
    const outcome = await buildLocalUploader({ disk: () => disk, fallback }).upload({ chatId: CHAT, fileName: 'f.png', mimeType: 'image/png', kind: 'image', bytes: await png() });
    if (!outcome.ok) throw new Error('upload failed');
    const full = await request(appWith(disk)).get(outcome.media.url).expect(200);
    expect(full.headers['cache-control']).toContain('immutable');
    expect(full.headers['content-type']).toBe('image/png');
    const part = await request(appWith(disk)).get(outcome.media.url).set('Range', 'bytes=0-9').expect(206);
    expect(part.body.length).toBe(10);
    await request(appWith(disk)).get('/media/../../etc/passwd').expect(404);
    await request(appWith(disk)).get(`/media/apps/lilachat/${CHAT}/no-existe.png`).expect(404);
  });

  it('the OTA store on the same disk is not served as media, and a broken escape is a 404 (audit 15/12/2026)', async () => {
    // Arrange
    await mkdir(path.join(root, 'ota'), { recursive: true });
    await writeFile(path.join(root, 'ota', 'no-update.json'), '{}');
    // Act
    const ota = await request(appWith(disk)).get('/media/ota/no-update.json');
    const broken = await request(appWith(disk)).get('/media/%E0%A4%A');
    // Assert
    expect(ota.status).toBe(404);
    expect([400, 404]).toContain(broken.status);
  });

  it('?download=<name> hands the file as a download with the name it was sent with (José 17/11: a KML)', async () => {
    // Arrange
    const outcome = await buildLocalUploader({ disk: () => disk, fallback }).upload({ chatId: CHAT, fileName: 'f.png', mimeType: 'image/png', kind: 'image', bytes: await png() });
    if (!outcome.ok) throw new Error('upload failed');
    // Act
    const named = await request(appWith(disk)).get(`${outcome.media.url}?download=${encodeURIComponent('METRADOS 161126.kml')}`).expect(200);
    const plain = await request(appWith(disk)).get(outcome.media.url).expect(200);
    // Assert
    expect(named.headers['content-disposition']).toBe('attachment; filename="METRADOS 161126.kml"');
    expect(plain.headers['content-disposition']).toBeUndefined();
  });

  /**
   * Audit 15/12/2026: a chat file is served from the app's own origin, so an uploaded `.html` or `.svg`
   * opened by its link ran script next to the session cookie. Active types are now sandboxed and downloaded;
   * photos, videos and PDFs keep opening in place.
   */
  it('an uploaded html or svg never runs on our origin: sandboxed, downloaded and nosniff', async () => {
    // Arrange
    const uploader = buildLocalUploader({ disk: () => disk, fallback });
    const html = await uploader.upload({ chatId: CHAT, fileName: 'trap.html', mimeType: 'text/html', kind: 'file', bytes: Buffer.from('<script>alert(1)</script>') });
    const svg = await uploader.upload({ chatId: CHAT, fileName: 'trap.svg', mimeType: 'image/svg+xml', kind: 'file', bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') });
    const photo = await uploader.upload({ chatId: CHAT, fileName: 'f.png', mimeType: 'image/png', kind: 'image', bytes: await png() });
    if (!html.ok || !svg.ok || !photo.ok) throw new Error('upload failed');
    // Act
    const servedHtml = await request(appWith(disk)).get(html.media.url).expect(200);
    const servedSvg = await request(appWith(disk)).get(svg.media.url).expect(200);
    const servedPhoto = await request(appWith(disk)).get(photo.media.url).expect(200);
    // Assert
    for (const active of [servedHtml, servedSvg]) {
      expect(active.headers['content-security-policy']).toContain('sandbox');
      expect(active.headers['content-disposition']).toMatch(/^attachment/);
      expect(active.headers['x-content-type-options']).toBe('nosniff');
    }
    expect(servedPhoto.headers['x-content-type-options']).toBe('nosniff');
    expect(servedPhoto.headers['content-security-policy']).toBeUndefined();
    expect(servedPhoto.headers['content-disposition']).toBeUndefined();
  });

  it('without the disk a read answers 503 with Retry-After, never 404: the photo comes back by itself', async () => {
    await rm(path.join(root, MEDIA_MARKER));
    const answer = await request(appWith(disk)).get(`/media/apps/lilachat/${CHAT}/x.png`).expect(503);
    expect(answer.headers['retry-after']).toBe('5');
  });

  it('our URLs get our host and lila’s keep lila’s, so old and new messages both load', () => {
    process.env.LILA_PUBLIC_URL = 'https://lila.example.com';
    expect(toAbsoluteMediaUrl(`/media/apps/lilachat/${CHAT}/a.png`)).toBe(`https://obrix.constroad.com/media/apps/lilachat/${CHAT}/a.png`);
    expect(toAbsoluteMediaUrl('/files/companies/constroad/a.png')).toBe('https://lila.example.com/files/companies/constroad/a.png');
    expect(ownMediaRelative(`https://lilachat.constroad.com/media/apps/lilachat/${CHAT}/a.png`)).toBe(`apps/lilachat/${CHAT}/a.png`);
    expect(ownMediaRelative(`https://obrix.constroad.com/media/apps/lilachat/${CHAT}/a.png`)).toBe(`apps/lilachat/${CHAT}/a.png`);
    expect(ownMediaRelative('https://lila.example.com/files/a.png')).toBeNull();
  });
});

/** José 30/11: a finished resumable upload goes from its file to the disk, never whole in memory. */
describe('a file already on disk', () => {
  it('is streamed into the media disk with the same answer as the bytes', async () => {
    const bytes = await png();
    const source = path.join(root, 'pieces.png');
    await writeFile(source, bytes);

    const outcome = await buildLocalUploader({ disk: () => disk, fallback }).uploadFile!({ chatId: CHAT, fileName: 'grande.png', mimeType: 'image/png', kind: 'image', filePath: source, sizeBytes: bytes.length });

    expect(outcome).toMatchObject({ ok: true, media: { thumbnailStatus: 'ready', sizeBytes: bytes.length } });
    if (!outcome.ok) return;
    expect(await readFile(path.join(root, outcome.media.url.replace('/media/', '')))).toEqual(bytes);
  });

  it('without the disk it goes to the fallback, read whole only when the fallback cannot take a file', async () => {
    const source = path.join(root, 'small.bin');
    await writeFile(source, Buffer.from('abc'));
    const absent = new Disco(path.join(root, 'nowhere'), { marca: MEDIA_MARKER });

    await buildLocalUploader({ disk: () => absent, fallback }).uploadFile!({ chatId: CHAT, fileName: 'a.bin', mimeType: 'application/octet-stream', kind: 'file', filePath: source, sizeBytes: 3 });

    expect(fallback.upload).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'a.bin', bytes: Buffer.from('abc') }));
  });
});

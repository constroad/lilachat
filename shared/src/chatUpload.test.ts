import { describe, expect, it } from 'vitest';
import { chatUploadFieldsOf, declaredSizeCeiling, sendChatFile, type ChatUploadFields } from './chatUpload.js';
import { sealedMediaSize } from './mediaCrypto.js';
import { memoryResumeStore, type UploadReply, type UploadRequest, type UploadTransport } from './resumableUpload.js';

const base: ChatUploadFields = { chatId: 'c1', clientKey: 'k1', fileName: 'Ríos.mp4', mimeType: 'video/mp4' };
const reply = (status: number, headers: Record<string, string> = {}, text = ''): UploadReply => ({ status, text, header: (name) => headers[name.toLowerCase()] ?? null });

describe('chatUploadFieldsOf', () => {
  it('carries what the multipart form carried, as strings, the onda separated by commas', () => {
    const fields = chatUploadFieldsOf({ ...base, caption: ' hola ', durationMs: 4200, width: 800, height: 600, onda: [10, 50, 90], albumId: 'alb', target: { hiloDe: 3, enElChat: true } });

    expect(fields).toEqual({ chatId: 'c1', clientKey: 'k1', fileName: 'Ríos.mp4', mimeType: 'video/mp4', caption: ' hola ', durationMs: '4200', width: '800', height: '600', onda: '10,50,90', albumId: 'alb', hiloDe: '3', enElChat: 'true' });
  });

  it('a camera shot carries its stamp; a lone width without height is not sent', () => {
    const fields = chatUploadFieldsOf({ ...base, width: 800, stamp: { timemark: true, point: null, logo: true, takenAt: '2026-11-13T15:00:00.000Z' } });

    expect(fields).toMatchObject({ logo: '1', takenAt: '2026-11-13T15:00:00.000Z' });
    expect(fields.stamp).toBeTruthy();
    expect(fields.width).toBeUndefined();
  });

  it('a file of the WhatsApp tab names its group and its batch, and the server reads them back the same', async () => {
    const { whatsappUploadOf } = await import('./clientWhatsapp.js');
    const whatsapp = { groupKey: '120363000000000001@g.us', serviceId: 'srv-1', batch: 'almx12abc', total: 3 };
    const fields = chatUploadFieldsOf({ ...base, caption: 'Avance', whatsapp });

    expect(fields).toMatchObject({ caption: 'Avance', waGroupKey: whatsapp.groupKey, waServiceId: 'srv-1', waBatch: 'almx12abc', waTotal: '3' });
    expect(whatsappUploadOf(fields)).toEqual(whatsapp);
  });

  it('a secret chat sends nothing readable beside the encrypted file', () => {
    const envelope = { v: 1 as const, nonce: 'bm9uY2U=', ciphertext: 'c2VjcmV0bw==' };
    const fields = chatUploadFieldsOf({ ...base, caption: 'secreto', sealed: { envelope, kind: 'video' } });

    expect(fields).toEqual({ chatId: 'c1', clientKey: 'k1', fileName: 'sellado', mimeType: 'application/octet-stream', envelope: JSON.stringify(envelope), sealedKind: 'video' });
  });
});

describe('declaredSizeCeiling', () => {
  it('lets a sealed file be its tags bigger than the plain ceiling', () => {
    expect(declaredSizeCeiling(1000, false)).toBe(1000);
    expect(declaredSizeCeiling(1000, true)).toBe(sealedMediaSize(1000));
  });
});

describe('sendChatFile', () => {
  /** The tus server plus the complete step, answering `completeStatus`. */
  function server(completeStatus: number, completeText = '{"message":{"seq":7}}') {
    const seen: UploadRequest[] = [];
    let offset = 0;
    const transport: UploadTransport = async (request) => {
      seen.push(request);
      if (request.url.endsWith('/api/media/complete')) return reply(completeStatus, {}, completeText);
      if (request.method === 'POST') return reply(201, { location: '/api/media/tus/up1' });
      if (request.method === 'HEAD') return reply(200, { 'upload-offset': String(offset) });
      offset = request.range!.end;
      return reply(204, { 'upload-offset': String(offset) });
    };
    return { transport, seen };
  }
  const deps = (transport: UploadTransport, store = memoryResumeStore()) => ({ origin: 'https://lilachat.constroad.com', token: 'jwt', transport, store, wait: async () => undefined });

  it('uploads, then asks for the message with the fields and the upload id', async () => {
    const tus = server(201);
    const store = memoryResumeStore();

    const sent = await sendChatFile(deps(tus.transport, store), { size: 12, fields: { ...base, caption: 'obra' } }, () => undefined);

    expect(sent).toEqual({ kind: 'answered', status: 201, text: '{"message":{"seq":7}}' });
    const last = tus.seen.at(-1)!;
    expect(last.url).toBe('https://lilachat.constroad.com/api/media/complete');
    expect(JSON.parse(last.body!)).toEqual({ chatId: 'c1', clientKey: 'k1', fileName: 'Ríos.mp4', mimeType: 'video/mp4', caption: 'obra', uploadId: 'up1' });
    expect(await store.get('k1')).toBeNull();
  });

  it('marks a sealed upload in its metadata, so the server allows its tags', async () => {
    const tus = server(201);
    const envelope = { v: 1 as const, nonce: 'bm9uY2U=', ciphertext: 'c2VjcmV0bw==' };

    await sendChatFile(deps(tus.transport), { size: 12, fields: { ...base, sealed: { envelope, kind: 'image' } } }, () => undefined);

    expect(tus.seen[0]!.headers['Upload-Metadata']).toContain('sealed MQ==');
  });

  it('a busy server keeps the address to resume; a refusal forgets it; a lost upload is sent again', async () => {
    const busyStore = memoryResumeStore();
    expect(await sendChatFile(deps(server(503).transport, busyStore), { size: 12, fields: base }, () => undefined)).toMatchObject({ kind: 'answered', status: 503 });
    expect(await busyStore.get('k1')).toBe('https://lilachat.constroad.com/api/media/tus/up1');

    const refusedStore = memoryResumeStore();
    await sendChatFile(deps(server(403, '{"message":"No eres parte de este chat."}').transport, refusedStore), { size: 12, fields: base }, () => undefined);
    expect(await refusedStore.get('k1')).toBeNull();

    const goneStore = memoryResumeStore();
    const gone = await sendChatFile(deps(server(410, '{"message":"La subida ya no está. Se envía de nuevo."}').transport, goneStore), { size: 12, fields: base }, () => undefined);
    expect(gone).toEqual({ kind: 'failed', ok: false, reason: 'La subida ya no está. Se envía de nuevo.', retryable: true });
    expect(await goneStore.get('k1')).toBeNull();
  });

  it('a refusal of the bytes never asks for the message', async () => {
    const transport: UploadTransport = async (request) => (request.method === 'POST' ? reply(413, {}, '{"message":"Ese archivo pesa 2.0 GB y el máximo por archivo es 1.0 GB."}') : null);
    const seen: string[] = [];

    const sent = await sendChatFile(deps((request, onSent) => (seen.push(request.url), transport(request, onSent))), { size: 12, fields: base }, () => undefined);

    expect(sent).toEqual({ kind: 'failed', ok: false, reason: 'Ese archivo pesa 2.0 GB y el máximo por archivo es 1.0 GB.', retryable: false });
    expect(seen).toEqual(['https://lilachat.constroad.com/api/media/tus']);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { rescueUploads } from './uploadRescue.js';
import {
  UPLOAD_CHUNK_BYTES,
  memoryResumeStore,
  resolveUploadUrl,
  uploadResumable,
  xhrTransport,
  type UploadReply,
  type UploadRequest,
  type UploadTransport,
  type XhrLike,
} from './resumableUpload.js';

type Stored = { length: number; offset: number; metadata: string };

/** A tus 1.0.0 server in memory: creation, HEAD and PATCH, with the hooks a test needs to cut it. */
function fakeTusServer(options: { refuseCreation?: { status: number; text: string }; dropPatchAt?: number[]; loseUploads?: boolean } = {}) {
  const uploads = new Map<string, Stored>();
  const log: string[] = [];
  let patches = 0;
  const reply = (status: number, headers: Record<string, string> = {}, text = ''): UploadReply => ({ status, text, header: (name) => headers[name.toLowerCase()] ?? null });
  const create = (request: UploadRequest): UploadReply => {
    if (options.refuseCreation) return reply(options.refuseCreation.status, {}, options.refuseCreation.text);
    const id = `u${uploads.size + 1}`;
    uploads.set(id, { length: Number(request.headers['Upload-Length']), offset: 0, metadata: request.headers['Upload-Metadata'] ?? '' });
    return reply(201, { location: `/api/media/tus/${id}` });
  };
  const patch = (request: UploadRequest, stored: Stored, onSent: (bytes: number) => void): UploadReply | null => {
    patches += 1;
    if (options.dropPatchAt?.includes(patches)) return null;
    if (Number(request.headers['Upload-Offset']) !== stored.offset) return reply(409);
    const sent = request.range!.end - request.range!.start;
    onSent(sent / 2);
    stored.offset += sent;
    return reply(204, { 'upload-offset': String(stored.offset) });
  };
  const transport: UploadTransport = async (request, onSent) => {
    log.push(`${request.method} ${request.url}`);
    if (request.method === 'POST') return create(request);
    if (options.loseUploads) uploads.clear();
    const stored = uploads.get(request.url.split('/').pop() ?? '');
    if (!stored) return reply(404);
    if (request.method === 'DELETE') return uploads.delete(request.url.split('/').pop() ?? ''), reply(204);
    if (request.method === 'HEAD') return reply(200, { 'upload-offset': String(stored.offset), 'upload-length': String(stored.length) });
    return patch(request, stored, onSent);
  };
  return { transport, uploads, log };
}

const noWait = async () => undefined;
const deps = (transport: UploadTransport, store = memoryResumeStore()) => ({ endpoint: 'https://lilachat.constroad.com/api/media/tus', token: 'jwt', transport, store, wait: noWait });
const bigFile = (size: number) => ({ key: 'clave-1', size, metadata: { chatId: '6a7e17a94f3b25138a1f5a0f', clientKey: 'clave-1' } });

describe('uploadResumable', () => {
  it('creates the upload, sends every piece in order and reports the progress', async () => {
    const server = fakeTusServer();
    const progress: number[] = [];
    const size = UPLOAD_CHUNK_BYTES * 2 + 10;

    const outcome = await uploadResumable(deps(server.transport), bigFile(size), (ratio) => progress.push(ratio));

    expect(outcome).toEqual({ ok: true, uploadId: 'u1' });
    expect(server.uploads.get('u1')).toMatchObject({ length: size, offset: size });
    expect(server.log.filter((line) => line.startsWith('PATCH'))).toHaveLength(3);
    expect(progress.at(-1)).toBe(1);
    expect(progress.every((ratio, index) => index === 0 || ratio >= progress[index - 1]!)).toBe(true);
  });

  it('sends the session, the protocol version and the metadata in base64', async () => {
    const seen: UploadRequest[] = [];
    const server = fakeTusServer();
    const spy: UploadTransport = (request, onSent) => (seen.push(request), server.transport(request, onSent));

    await uploadResumable(deps(spy), bigFile(5), () => undefined);

    expect(seen[0]!.headers).toMatchObject({ Authorization: 'Bearer jwt', 'Tus-Resumable': '1.0.0', 'Upload-Length': '5' });
    expect(seen[0]!.headers['Upload-Metadata']).toBe('chatId NmE3ZTE3YTk0ZjNiMjUxMzhhMWY1YTBm,clientKey Y2xhdmUtMQ==');
    expect(seen[1]!.headers).toMatchObject({ 'Upload-Offset': '0', 'Content-Type': 'application/offset+octet-stream' });
  });

  it('resumes from where the server stopped after a cut, without sending the start again', async () => {
    const store = memoryResumeStore();
    const size = UPLOAD_CHUNK_BYTES * 3;
    const cut = fakeTusServer({ dropPatchAt: [2, 3, 4, 5] });

    const first = await uploadResumable(deps(cut.transport, store), bigFile(size), () => undefined);
    expect(first).toMatchObject({ ok: false, retryable: true });

    const resumed = fakeTusServer();
    resumed.uploads.set('u1', { ...cut.uploads.get('u1')! });
    const second = await uploadResumable(deps(resumed.transport, store), bigFile(size), () => undefined);

    expect(second).toEqual({ ok: true, uploadId: 'u1' });
    expect(resumed.log[0]).toBe('HEAD https://lilachat.constroad.com/api/media/tus/u1');
    expect(resumed.log.filter((line) => line.startsWith('PATCH'))).toHaveLength(2);
    expect(resumed.log.some((line) => line.startsWith('POST'))).toBe(false);
  });

  it('rides out a short cut inside the same attempt (one lost piece is retried, not the file)', async () => {
    const server = fakeTusServer({ dropPatchAt: [1] });

    const outcome = await uploadResumable(deps(server.transport), bigFile(UPLOAD_CHUNK_BYTES), () => undefined);

    expect(outcome).toEqual({ ok: true, uploadId: 'u1' });
    expect(server.log).toContain('HEAD https://lilachat.constroad.com/api/media/tus/u1');
  });

  it('starts over when the server no longer has the upload (expired)', async () => {
    const store = memoryResumeStore();
    await store.set('clave-1', 'https://lilachat.constroad.com/api/media/tus/old');
    const server = fakeTusServer();

    const outcome = await uploadResumable(deps(server.transport, store), bigFile(10), () => undefined);

    expect(outcome).toEqual({ ok: true, uploadId: 'u1' });
    expect(await store.get('clave-1')).toBe('https://lilachat.constroad.com/api/media/tus/u1');
  });

  it('a refusal at creation says what the server said and is final; a busy server is retried later', async () => {
    const tooBig = fakeTusServer({ refuseCreation: { status: 413, text: '{"message":"Ese archivo pesa 2.0 GB y el máximo por archivo es 1.0 GB."}' } });
    const busy = fakeTusServer({ refuseCreation: { status: 503, text: 'no json' } });

    expect(await uploadResumable(deps(tooBig.transport), bigFile(10), () => undefined)).toEqual({ ok: false, reason: 'Ese archivo pesa 2.0 GB y el máximo por archivo es 1.0 GB.', retryable: false });
    expect(await uploadResumable(deps(busy.transport), bigFile(10), () => undefined)).toEqual({ ok: false, reason: 'No se pudo subir el archivo.', retryable: true });
  });

  it('no answer at all is a retryable cut, not a refusal', async () => {
    const outcome = await uploadResumable(deps(async () => null), bigFile(10), () => undefined);

    expect(outcome).toEqual({ ok: false, reason: 'Sin conexión. Se reintenta solo.', retryable: true });
  });
});

describe('resolveUploadUrl', () => {
  it('puts the host of the endpoint on a relative Location, and keeps an absolute one', () => {
    expect(resolveUploadUrl('https://lilachat.constroad.com/api/media/tus', '/api/media/tus/abc')).toBe('https://lilachat.constroad.com/api/media/tus/abc');
    expect(resolveUploadUrl('/api/media/tus', '/api/media/tus/abc')).toBe('/api/media/tus/abc');
    expect(resolveUploadUrl('/api/media/tus', 'https://x.constroad.com/api/media/tus/abc')).toBe('https://x.constroad.com/api/media/tus/abc');
  });
});

/** The XHR both the phone and the browser use, with the piece the platform reads. */
describe('xhrTransport', () => {
  function fakeXhr(answer: { status: number; headers?: Record<string, string>; text?: string } | 'error' | 'timeout') {
    const made: { method: string; url: string; headers: Record<string, string>; body: unknown; timeout: number }[] = [];
    const create = (): XhrLike => {
      const call = { method: '', url: '', headers: {} as Record<string, string>, body: undefined as unknown, timeout: 0 };
      made.push(call);
      const xhr: XhrLike = {
        timeout: 0,
        status: 0,
        responseText: '',
        upload: { onprogress: null },
        onload: null,
        onerror: null,
        ontimeout: null,
        open: (method, url) => Object.assign(call, { method, url }),
        setRequestHeader: (name, value) => void (call.headers[name] = value),
        getResponseHeader: (name) => (typeof answer === 'object' ? answer.headers?.[name.toLowerCase()] ?? null : null),
        send: (body) => {
          call.body = body;
          call.timeout = xhr.timeout;
          xhr.upload.onprogress?.({ loaded: 3 });
          if (answer === 'error') return xhr.onerror?.();
          if (answer === 'timeout') return xhr.ontimeout?.();
          Object.assign(xhr, { status: answer.status, responseText: answer.text ?? '' });
          xhr.onload?.();
        },
        abort: () => undefined,
      };
      return xhr;
    };
    return { create, made };
  }

  it('sends the piece the platform reads for the range, with the headers, and reads the answer', async () => {
    const xhr = fakeXhr({ status: 204, headers: { 'upload-offset': '8' } });
    const sent: number[] = [];
    const transport = xhrTransport({ create: xhr.create, readChunk: (range) => `bytes ${range.start}-${range.end}`, timeoutMs: 1234 });

    const reply = await transport({ method: 'PATCH', url: '/u/1', headers: { 'Upload-Offset': '0' }, range: { start: 0, end: 8 } }, (bytes) => sent.push(bytes));

    expect(xhr.made[0]).toEqual({ method: 'PATCH', url: '/u/1', headers: { 'Upload-Offset': '0' }, body: 'bytes 0-8', timeout: 1234 });
    expect(reply?.status).toBe(204);
    expect(reply?.header('Upload-Offset')).toBe('8');
    expect(sent).toEqual([3]);
  });

  it('a JSON body goes as it is; a network error or a timeout comes back as no answer', async () => {
    const ok = fakeXhr({ status: 201, text: '{"a":1}' });
    const body = await xhrTransport({ create: ok.create, readChunk: () => null, timeoutMs: 1 })({ method: 'POST', url: '/c', headers: {}, body: '{"a":1}' }, () => undefined);
    expect([ok.made[0]!.body, body?.text]).toEqual(['{"a":1}', '{"a":1}']);

    for (const failure of ['error', 'timeout'] as const) {
      const broken = fakeXhr(failure);
      expect(await xhrTransport({ create: broken.create, readChunk: () => null, timeoutMs: 1 })({ method: 'HEAD', url: '/u', headers: {} }, () => undefined)).toBeNull();
    }
  });

  it('a piece hanging after a cut is dropped when the signal returns, and the file goes on from where the server is', async () => {
    vi.useFakeTimers();
    const aborted = vi.fn();
    const hung = { ...fakeXhr('error').create(), send: () => undefined, abort: aborted };
    const server = fakeTusServer();
    let pieces = 0;
    const transport: UploadTransport = (request, onSent) =>
      request.method === 'PATCH' && (pieces += 1) === 1 ? xhrTransport({ create: () => hung, readChunk: () => null, timeoutMs: 300_000 })(request, onSent) : server.transport(request, onSent);
    const sending = uploadResumable(deps(transport), bigFile(UPLOAD_CHUNK_BYTES), () => undefined);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(aborted).not.toHaveBeenCalled();
    rescueUploads();
    await vi.advanceTimersByTimeAsync(2_000);
    expect([await sending, aborted.mock.calls.length, pieces]).toEqual([{ ok: true, uploadId: 'u1' }, 1, 2]);
    vi.useRealTimers();
  });
});

describe('an upload called off half way (17/12)', () => {
  it('stops at once, takes away what was up and keeps no address to resume', async () => {
    const server = fakeTusServer();
    const store = memoryResumeStore();
    const stop = new AbortController();
    const outcome = await uploadResumable({ ...deps(server.transport, store), stop: stop.signal }, bigFile(UPLOAD_CHUNK_BYTES * 3), (ratio) => ratio > 0.3 && stop.abort());
    expect(outcome).toEqual({ ok: false, reason: 'Se canceló el envío.', retryable: false });
    expect(server.log.filter((line) => line.startsWith('PATCH'))).toHaveLength(1);
    expect(server.uploads.size).toBe(0);
    expect(await store.get('clave-1')).toBeNull();
  });

  it('the request on its way is cut, not waited for', async () => {
    const xhr: Partial<XhrLike> & { abort: () => void } = { upload: { onprogress: null }, open: () => undefined, setRequestHeader: () => undefined, send: () => undefined, abort: () => xhr.onabort?.() };
    const stop = new AbortController();
    const going = xhrTransport({ create: () => xhr as XhrLike, readChunk: () => null, timeoutMs: 1 })({ method: 'PATCH', url: 'x', headers: {}, range: { start: 0, end: 1 } }, () => undefined, stop.signal);
    stop.abort();
    expect(await going).toBeNull();
  });
});

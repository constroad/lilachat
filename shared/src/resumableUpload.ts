import { bytesToBase64 } from './e2ee.js';
import { isRetryableUploadStatus } from './media.js';
import { PIECE_PATIENCE, watchUpload, WHOLE_PATIENCE } from './uploadRescue.js';

/**
 * A chat file going up in resumable pieces: the tus 1.0.0 protocol, spoken to
 * the server's `@tus/server` (José 30/11: we have the tus package, so why could
 * a heavy file not go up?). PURE: the phone and the browser
 * only give how to send one request and how to read one piece of the file.
 *
 * Why pieces: one request per file died at Cloudflare's 100 MB body limit and
 * at any cut of the signal on site, and started from zero on every retry. A
 * piece that fails is sent again from the offset the server says it has.
 */
export const TUS_VERSION = '1.0.0';
/** Where the pieces go; `@tus/server` answers here. */
export const RESUMABLE_UPLOAD_PATH = '/api/media/tus';
/** Small enough for a weak signal on site to send one in about a minute, far below Cloudflare's 100 MB. */
export const UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024;
/** How long to wait before sending a lost piece again, inside the same attempt. */
const CHUNK_RETRY_DELAYS_MS: readonly number[] = [1_000, 3_000, 5_000];
const CREATED = 201;
const PIECE_STORED = 204;
const OFFSET_CONFLICT = 409;
const GONE_STATUSES: ReadonlySet<number> = new Set([403, 404, 410]);
const NO_ANSWER = 'Sin conexión. Se reintenta solo.';
const FAILED = 'No se pudo subir el archivo.';
const CALLED_OFF = 'Se canceló el envío.';

export type UploadRange = { start: number; end: number };
export type UploadRequest = { method: 'POST' | 'HEAD' | 'PATCH' | 'DELETE'; url: string; headers: Record<string, string>; range?: UploadRange; body?: string };
export type UploadReply = { status: number; text: string; header: (name: string) => string | null };
/** The part of `AbortSignal` this needs; both platforms have it. */
export type StopSignal = { readonly aborted: boolean; addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void; removeEventListener(type: 'abort', listener: () => void): void };
/** Sends one request; null when no answer came back (network, timeout, or `stop`). `onSent`: bytes of the body sent so far. */
export type UploadTransport = (request: UploadRequest, onSent: (bytes: number) => void, stop?: StopSignal) => Promise<UploadReply | null>;
/** Where an upload's address is kept between attempts, by the file's own key. */
export type ResumeStore = { get(key: string): Promise<string | null>; set(key: string, url: string): Promise<void>; forget(key: string): Promise<void> };
export type ResumableDeps = { endpoint: string; token: string; transport: UploadTransport; store: ResumeStore; wait?: (ms: number) => Promise<void>; /** Called off by the person who sends it. */ stop?: StopSignal };
/** `metadata` values are ASCII (ids and keys): the file's name travels later, with the message. */
export type ResumableFile = { key: string; size: number; metadata: Record<string, string> };
export type UploadFailure = { ok: false; reason: string; retryable: boolean };
export type ResumableOutcome = { ok: true; uploadId: string } | UploadFailure;

type Located = { url: string; offset: number };
type Context = ResumableDeps & { wait: (ms: number) => Promise<void> };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const noProgress = () => undefined;

/** Keeps addresses while the tab or the process lives (the web's queue lives in memory too). */
export function memoryResumeStore(): ResumeStore {
  const urls = new Map<string, string>();
  return {
    get: async (key) => urls.get(key) ?? null,
    set: async (key, url) => void urls.set(key, url),
    forget: async (key) => void urls.delete(key),
  };
}

/** A relative `Location` gets the endpoint's host: the server answers relative ones behind Cloudflare. */
export function resolveUploadUrl(endpoint: string, location: string): string {
  if (/^https?:\/\//i.test(location)) return location;
  const origin = /^(https?:\/\/[^/]+)/i.exec(endpoint)?.[1] ?? '';
  return `${origin}${location}`;
}

const asciiBase64 = (value: string): string => bytesToBase64(Uint8Array.from(value, (char) => char.charCodeAt(0) & 0xff));
const encodeMetadata = (metadata: Record<string, string>): string => Object.entries(metadata).map(([key, value]) => `${key} ${asciiBase64(value)}`).join(',');
const baseHeaders = (context: Context): Record<string, string> => ({ Authorization: `Bearer ${context.token}`, 'Tus-Resumable': TUS_VERSION });

function offsetOf(reply: UploadReply): number | null {
  const offset = Number(reply.header('Upload-Offset'));
  return reply.header('Upload-Offset') !== null && Number.isInteger(offset) && offset >= 0 ? offset : null;
}

/** What the server said, when it said it as `{ message }`. */
export function failureOf(reply: UploadReply, fallback: string = FAILED): UploadFailure {
  let message: unknown;
  try {
    message = (JSON.parse(reply.text) as { message?: unknown }).message;
  } catch {
    message = undefined;
  }
  return { ok: false, reason: typeof message === 'string' && message ? message : fallback, retryable: isRetryableUploadStatus(reply.status) };
}

const noAnswer = (): UploadFailure => ({ ok: false, reason: NO_ANSWER, retryable: true });

async function create(context: Context, file: ResumableFile): Promise<Located | UploadFailure> {
  const headers = { ...baseHeaders(context), 'Upload-Length': String(file.size), 'Upload-Metadata': encodeMetadata(file.metadata) };
  const reply = await context.transport({ method: 'POST', url: context.endpoint, headers }, noProgress);
  if (!reply) return noAnswer();
  const location = reply.header('Location');
  if (reply.status !== CREATED || !location) return failureOf(reply);
  const url = resolveUploadUrl(context.endpoint, location);
  await context.store.set(file.key, url);
  return { url, offset: 0 };
}

/** The offset the server has, or null when it has nothing (or did not answer). */
async function headOffset(context: Context, url: string): Promise<{ offset: number | null; answered: boolean }> {
  const reply = await context.transport({ method: 'HEAD', url, headers: baseHeaders(context) }, noProgress);
  return { offset: reply && reply.status < 300 ? offsetOf(reply) : null, answered: reply !== null };
}

/** The upload this file already has on the server, or a new one. */
async function locate(context: Context, file: ResumableFile): Promise<Located | UploadFailure> {
  const saved = await context.store.get(file.key);
  if (saved) {
    const head = await headOffset(context, saved);
    if (!head.answered) return noAnswer();
    if (head.offset !== null) return { url: saved, offset: head.offset };
    await context.store.forget(file.key);
  }
  return create(context, file);
}

async function sendPiece(context: Context, url: string, offset: number, end: number, onSent: (bytes: number) => void): Promise<UploadReply | null> {
  const headers = { ...baseHeaders(context), 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' };
  return context.transport({ method: 'PATCH', url, headers, range: { start: offset, end } }, onSent, context.stop);
}

/** A piece that did not land: it ends this attempt (and how), or it is worth sending again. */
async function missedPiece(context: Context, file: ResumableFile, reply: UploadReply | null, misses: number): Promise<UploadFailure | 'resend'> {
  if (reply && GONE_STATUSES.has(reply.status)) {
    // Expired or removed on the server: the next attempt starts a new upload.
    await context.store.forget(file.key);
    return { ...failureOf(reply), retryable: true };
  }
  if (reply && reply.status !== OFFSET_CONFLICT && !isRetryableUploadStatus(reply.status)) return failureOf(reply);
  if (misses >= CHUNK_RETRY_DELAYS_MS.length) return reply ? failureOf(reply) : noAnswer();
  return 'resend';
}

/** Every piece from where the server is; a lost one is resent from the offset the server reports, a few times. */
async function sendPieces(context: Context, file: ResumableFile, at: Located, onProgress: (ratio: number) => void): Promise<UploadFailure | null> {
  let offset = at.offset;
  let misses = 0;
  while (offset < file.size) {
    if (context.stop?.aborted) return null;
    const from = offset;
    const reply = await sendPiece(context, at.url, from, Math.min(file.size, from + UPLOAD_CHUNK_BYTES), (bytes) => onProgress((from + bytes) / file.size));
    const next = reply?.status === PIECE_STORED ? offsetOf(reply) : null;
    if (next !== null) {
      [offset, misses] = [next, 0];
      onProgress(offset / file.size);
      continue;
    }
    const verdict = await missedPiece(context, file, reply, misses);
    if (verdict !== 'resend') return verdict;
    await context.wait(CHUNK_RETRY_DELAYS_MS[misses]!);
    misses += 1;
    offset = (await headOffset(context, at.url)).offset ?? offset;
  }
  return null;
}

/** What was already up leaves the server; without signal it expires there by itself. */
async function callOff(context: Context, file: ResumableFile, url: string): Promise<UploadFailure> {
  await context.store.forget(file.key);
  await context.transport({ method: 'DELETE', url, headers: baseHeaders(context) }, noProgress);
  return { ok: false, reason: CALLED_OFF, retryable: false };
}

/** The whole file on the server, resumed from wherever an earlier attempt stopped. */
export async function uploadResumable(deps: ResumableDeps, file: ResumableFile, onProgress: (ratio: number) => void): Promise<ResumableOutcome> {
  const context: Context = { ...deps, wait: deps.wait ?? sleep };
  const located = await locate(context, file);
  if ('ok' in located) return located;
  const failure = await sendPieces(context, file, located, onProgress);
  if (context.stop?.aborted) return callOff(context, file, located.url);
  if (failure) return failure;
  onProgress(1);
  return { ok: true, uploadId: located.url.split('/').pop() ?? '' };
}

/**
 * The part of `XMLHttpRequest` this needs: the browser's and React Native's both
 * have it. XHR and not `fetch`: it is the only one that reports upload progress,
 * and React Native sends a binary piece from it natively.
 */
export type XhrLike = {
  timeout: number;
  status: number;
  responseText: string;
  upload: { onprogress: ((event: { loaded: number }) => void) | null };
  onload: (() => void) | null;
  onerror: (() => void) | null;
  ontimeout: (() => void) | null;
  onabort?: (() => void) | null;
  abort(): void;
  open(method: string, url: string): void;
  setRequestHeader(name: string, value: string): void;
  getResponseHeader(name: string): string | null;
  send(body?: unknown): void;
  abort(): void;
};

/** `readChunk`: the platform's piece of the file (a `Blob` slice on the web, the bytes on the phone). */
export function xhrTransport(options: { create: () => XhrLike; readChunk: (range: UploadRange) => unknown; timeoutMs: number }): UploadTransport {
  return (request, onSent, stop) =>
    new Promise((settle) => {
      const abort = () => xhr.abort();
      const resolve = (reply: UploadReply | null) => {
        stop?.removeEventListener('abort', abort);
        settle(reply);
      };
      const xhr = options.create();
      xhr.open(request.method, request.url);
      xhr.timeout = options.timeoutMs;
      Object.entries(request.headers).forEach(([name, value]) => xhr.setRequestHeader(name, value));
      const finish = (reply: UploadReply | null) => {
        watched.done();
        resolve(reply);
      };
      // With a body of its own it is the last step: the server may be saving a big video.
      const watched = watchUpload(request.body === undefined ? PIECE_PATIENCE : WHOLE_PATIENCE, () => {
        resolve(null);
        xhr.abort();
      }, request.body !== undefined);
      const size = request.range ? request.range.end - request.range.start : 0;
      xhr.upload.onprogress = (event) => {
        watched.moved(event.loaded >= size);
        onSent(event.loaded);
      };
      xhr.onload = () => finish({ status: xhr.status, text: xhr.responseText ?? '', header: (name) => xhr.getResponseHeader(name) });
      xhr.onerror = () => finish(null);
      xhr.ontimeout = () => finish(null);
      xhr.onabort = () => finish(null);
      stop?.addEventListener('abort', abort, { once: true });
      xhr.send(request.range ? options.readChunk(request.range) : request.body ?? null);
    });
}

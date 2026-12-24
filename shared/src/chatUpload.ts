import type { FormPhotoStamp } from './appActions.js';
import type { Envelope } from './e2ee.js';
import { isRetryableUploadStatus, type MediaKind } from './media.js';
import { sealedMediaSize } from './mediaCrypto.js';
import { messageTargetFields, type MessageTarget } from './messageTarget.js';
import { whatsappUploadFields, type WhatsappUpload } from './clientWhatsapp.js';
import { stampFieldsOf } from './photoStamp.js';
import { RESUMABLE_UPLOAD_PATH, failureOf, uploadResumable, type ResumeStore, type StopSignal, type UploadFailure, type UploadTransport } from './resumableUpload.js';

/**
 * A chat file from the phone or the browser: its bytes go up in resumable
 * pieces, then ONE request turns the finished upload into the message, with the
 * same fields the multipart route reads (`server/src/mediaPublish.ts`). The
 * message is idempotent by `clientKey`, so repeating the last step never
 * duplicates it.
 */
export const COMPLETE_UPLOAD_PATH = '/api/media/complete';
/** The server lost the finished upload (expired, or already used): send it again from the start. */
export const UPLOAD_GONE_STATUS = 410;
const SEALED_NAME = 'sellado';
const SEALED_MIME = 'application/octet-stream';

export type ChatUploadSealed = { envelope: Envelope; kind: MediaKind };
export type ChatUploadFields = {
  chatId: string;
  clientKey: string;
  fileName: string;
  mimeType: string;
  caption?: string;
  durationMs?: number;
  width?: number;
  height?: number;
  onda?: number[];
  albumId?: string;
  target?: MessageTarget;
  stamp?: FormPhotoStamp;
  /** Sent from a client's «WhatsApp» tab: it goes to that group once its batch is up (José 24/12). */
  whatsapp?: WhatsappUpload;
  /** A secret chat's file: nothing readable travels beside it. */
  sealed?: ChatUploadSealed;
};

/** A secret chat's file: no name, caption, shape or album beside the encrypted bytes. */
function sealedFields(params: ChatUploadFields, sealed: ChatUploadSealed): Record<string, string> {
  return { chatId: params.chatId, clientKey: params.clientKey, fileName: SEALED_NAME, mimeType: SEALED_MIME, envelope: JSON.stringify(sealed.envelope), sealedKind: sealed.kind };
}

/** What travels beside the file, as the strings the server reads (the onda separated by commas). */
export function chatUploadFieldsOf(params: ChatUploadFields): Record<string, string> {
  if (params.sealed) return sealedFields(params, params.sealed);
  const fields: Record<string, string> = { chatId: params.chatId, clientKey: params.clientKey, fileName: params.fileName, mimeType: params.mimeType };
  if (params.caption) fields.caption = params.caption;
  if (params.durationMs) fields.durationMs = String(params.durationMs);
  if (params.onda?.length) fields.onda = params.onda.join(',');
  if (params.albumId) fields.albumId = params.albumId;
  if (params.width && params.height) Object.assign(fields, { width: String(params.width), height: String(params.height) });
  for (const [field, value] of messageTargetFields(params.target ?? {})) fields[field] = value;
  if (params.whatsapp) Object.assign(fields, whatsappUploadFields(params.whatsapp));
  return { ...fields, ...stampFieldsOf(params.stamp) };
}

/** The ceiling the tus server applies to a declared size: a sealed file carries one tag per chunk. */
export const declaredSizeCeiling = (maxBytes: number, sealed: boolean): number => (sealed ? sealedMediaSize(maxBytes) : maxBytes);

export type ChatFileDeps = { origin: string; token: string; transport: UploadTransport; store: ResumeStore; wait?: (ms: number) => Promise<void>; /** Only until the last byte is up: from there the message is already being made. */ stop?: StopSignal };
/** `answered`: the server's answer to the message (2xx or a refusal); `failed`: the bytes did not reach it. */
export type SentChatFile = { kind: 'answered'; status: number; text: string } | (UploadFailure & { kind: 'failed' });

const failed = (failure: UploadFailure): SentChatFile => ({ ...failure, kind: 'failed' });

async function complete(deps: ChatFileDeps, uploadId: string, fields: Record<string, string>): Promise<SentChatFile> {
  const headers = { Authorization: `Bearer ${deps.token}`, 'Content-Type': 'application/json' };
  const reply = await deps.transport({ method: 'POST', url: `${deps.origin}${COMPLETE_UPLOAD_PATH}`, headers, body: JSON.stringify({ ...fields, uploadId }) }, () => undefined);
  if (!reply) return failed({ ok: false, reason: 'Sin conexión. Se reintenta solo.', retryable: true });
  if (reply.status === UPLOAD_GONE_STATUS) {
    await deps.store.forget(fields.clientKey!);
    return failed({ ...failureOf(reply), retryable: true });
  }
  // Done or refused for good: the address is no use any more. A busy server keeps it to resume.
  if (reply.status < 300 || !isRetryableUploadStatus(reply.status)) await deps.store.forget(fields.clientKey!);
  return { kind: 'answered', status: reply.status, text: reply.text };
}

/** The file up (resumed when an earlier attempt left part of it) and then the message. */
export async function sendChatFile(deps: ChatFileDeps, file: { size: number; fields: ChatUploadFields }, onProgress: (ratio: number) => void): Promise<SentChatFile> {
  const fields = chatUploadFieldsOf(file.fields);
  const metadata = { chatId: file.fields.chatId, clientKey: file.fields.clientKey, ...(file.fields.sealed ? { sealed: '1' } : {}) };
  const endpoint = `${deps.origin}${RESUMABLE_UPLOAD_PATH}`;
  const uploaded = await uploadResumable({ ...deps, endpoint }, { key: file.fields.clientKey, size: file.size, metadata }, onProgress);
  return uploaded.ok ? complete(deps, uploaded.uploadId, fields) : failed(uploaded);
}

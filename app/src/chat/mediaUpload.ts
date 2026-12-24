import { isRetryableUploadStatus, resolveMediaKind, sendChatFile, validateMedia, type Envelope, type MessageTarget, type SentChatFile, type StopSignal, type TimemarkStampAsked, type WhatsappUpload } from '@lilachat/shared';
import { mensajeSubido } from './mensajeSubido';
import { phoneResumeStore, phoneTransport, sizeOnDisk } from './resumableUploads';
import type { ServerMessage } from './socketClient';

/**
 * A file from the phone. By HTTP and not by the socket: they are megabytes, and
 * the socket is for small, low-latency frames.
 *
 * In resumable pieces (José 30/11, `shared/src/resumableUpload.ts`): a 500 MB
 * video goes up piece by piece from disk, with progress, and a cut resumes
 * where it stopped instead of from zero. Then one request turns it into the
 * message.
 *
 * It does not go through the text outbox on purpose: that persists the CONTENT
 * of what is queued, and copies of videos in AsyncStorage would fill the phone.
 * A failed photo is retried from its own file, already on the system's disk.
 */
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://obrix.constroad.com';

/** A secret chat's photo or video ready to go up (pending 67): the encrypted copy and the sealed text with its key. */
export type SealedUpload = { uri: string; sizeBytes: number; envelope: Envelope; kind: 'image' | 'video' | 'audio' | 'file' };

export type UploadResult =
  | { ok: true; seq: number; url: string; thumbnailUrl?: string; mensaje?: ServerMessage }
  | { ok: false; reason: string; retryable: boolean };

export async function uploadMedia(params: {
  token: string;
  chatId: string;
  clientKey: string;
  uri: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  caption?: string;
  /** A voice note's real length, in ms: what shows at rest. */
  durationMs?: number;
  /** The photo's or video's shape (FL9). */
  width?: number;
  height?: number;
  /** A voice note's waveform (FL9). */
  onda?: number[];
  /** Sent together with other photos (pending 12). */
  albumId?: string;
  /** An answer to a message or a thread reply (José 10/11). */
  target?: MessageTarget;
  /** Sent from a client's «WhatsApp» tab: it goes to that group once its batch is up (José 24/12). */
  whatsapp?: WhatsappUpload;
  /** 0→1 while the bytes go up. A video without progress looks stuck. */
  onProgress?: (ratio: number) => void;
  /** A secret chat's photo or video (pending 67): only the encrypted file and its sealed text go up. */
  sealed?: SealedUpload;
  /** The chat camera's stamp (José 12/11). */
  stamp?: TimemarkStampAsked;
  /** Called off by the person who sends it (17/12). */
  signal?: StopSignal;
}): Promise<UploadResult> {
  // The SAME check as the server (shared engine): the person learns before waiting for an upload that would die at the end.
  const validation = validateMedia({ mimeType: params.mimeType, sizeBytes: params.sizeBytes });
  if (!validation.ok) return { ok: false, reason: validation.reason, retryable: false };

  const { onProgress, sealed, uri, sizeBytes, token, signal, ...fields } = params;
  const source = sealed ?? { uri, sizeBytes };
  const deps = { origin: BASE_URL, token, transport: phoneTransport(source.uri), store: phoneResumeStore, stop: signal };
  const sent = await sendChatFile(deps, { size: sizeOnDisk(source.uri, source.sizeBytes), fields: { ...fields, sealed } }, onProgress ?? (() => undefined));
  return resultOf(sent);
}

function payloadOf(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function resultOf(sent: SentChatFile): UploadResult {
  if (sent.kind === 'failed') return { ok: false, reason: sent.reason, retryable: sent.retryable };
  const payload = payloadOf(sent.text);
  if (sent.status < 200 || sent.status >= 300) {
    // A cut or a busy server comes back later; 413/403/400 = this file will not go.
    return { ok: false, reason: typeof payload.message === 'string' ? payload.message : 'No se pudo enviar.', retryable: isRetryableUploadStatus(sent.status) };
  }
  const message = payload.message as { seq: number } | undefined;
  return {
    ok: true,
    seq: message?.seq ?? 0,
    url: String(payload.url ?? ''),
    thumbnailUrl: typeof payload.thumbnailUrl === 'string' ? payload.thumbnailUrl : undefined,
    mensaje: mensajeSubido(payload),
  };
}

export { resolveMediaKind };

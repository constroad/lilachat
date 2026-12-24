import { readFile } from 'node:fs/promises';
import { dimensionValida, isAlbumId, messageTargetOf, trueImageMime, validateMedia, whatsappUploadOf, type MediaKind } from '@lilachat/shared';
import { Types } from 'mongoose';
import { ChatModel } from './chatModels.js';
import { parseSealedUpload, sealedSizeProblem, type SealedUpload } from './sealedUpload.js';
import { ForbiddenChatError, mensajePropioPorClave, sendMessage } from './chatService.js';
import { notifyThread, publicarMensaje } from './socket.js';
import { toAbsoluteMediaUrl, type MediaUploader, type UploadOutcome } from './mediaClient.js';
import { ondaValida } from './ondaDeVoz.js';
import { toClientMessage } from './messageView.js';
import { botsHearMessage } from './bots/botTriggers.js';
import { stampAskedOf } from './bots/stampAsked.js';
import { stampedChatMedia } from './chatMediaStamp.js';

/**
 * A received chat file becomes a message: the same steps for the multipart
 * route of old apps and for a finished resumable upload (José 30/11). The
 * storage and the message are one step: a file is only stored for a member,
 * after the retry check, and the message is created by the same `sendMessage`
 * as a text (membership, `seq`, idempotency by `clientKey`).
 */
const SEALED_NAME = 'sellado';
const SEALED_MIME = 'application/octet-stream';
/** A stamp reads the whole file in memory: only a camera shot is that small. */
const STAMP_MAX_BYTES = 200 * 1024 * 1024;

export type IncomingFile = {
  size: number;
  mimeType: string;
  fileName: string;
  /** The first bytes: they say what an image really is. */
  head(): Promise<Buffer>;
  /** The whole file in memory (multer), or its place on disk (a finished upload, never read whole). */
  source: { bytes: Buffer } | { path: string };
};
export type PublishAnswer = { status: number; body: Record<string, unknown> };
type Stored = { mimeType: string; fileName: string; sizeBytes: number; source: IncomingFile['source']; stamped: boolean };
type Validated = { ok: true; kind: MediaKind } | { ok: false; reason: string };

const answer = (status: number, message: string): PublishAnswer => ({ status, body: { message } });

/** Who is not a member gets 403. */
export async function memberProblem(chatId: string, userId: Types.ObjectId): Promise<{ status: number; message: string } | null> {
  if (!Types.ObjectId.isValid(chatId)) return { status: 403, message: 'No eres parte de este chat.' };
  const chat = await ChatModel.exists({ _id: chatId, 'members.userId': userId });
  return chat ? null : { status: 403, message: 'No eres parte de este chat.' };
}

/** Who is not a member gets 403; a plain file in a secret chat 403, a sealed one in an ordinary chat 400. */
async function chatProblem(chatId: string, userId: Types.ObjectId, sealed: boolean): Promise<{ status: number; message: string } | null> {
  if (!Types.ObjectId.isValid(chatId)) return { status: 403, message: 'No eres parte de este chat.' };
  const chat = await ChatModel.findOne({ _id: chatId, 'members.userId': userId }).select('encrypted').lean<{ encrypted?: boolean } | null>();
  if (!chat) return { status: 403, message: 'No eres parte de este chat.' };
  if (chat.encrypted && !sealed) return { status: 403, message: 'Este chat es secreto: el archivo tiene que ir cifrado.' };
  if (!chat.encrypted && sealed) return { status: 400, message: 'Solo un chat secreto recibe archivos cifrados.' };
  return null;
}

function validationOf(file: IncomingFile, sealed: Extract<SealedUpload, { ok: true }> | null): Validated {
  if (!sealed) return validateMedia({ mimeType: file.mimeType, sizeBytes: file.size });
  const problem = sealedSizeProblem(file.size);
  return problem ? { ok: false, reason: problem } : { ok: true, kind: sealed.kind };
}

const wholeBytes = (source: IncomingFile['source']): Promise<Buffer> => ('bytes' in source ? Promise.resolve(source.bytes) : readFile(source.path));

/** What gets stored: the camera's stamp burned (José 12/11), or the file as it came with its true image type (14/11). */
async function contentOf(file: IncomingFile, kind: MediaKind, body: Record<string, unknown>, chatId: string): Promise<Stored> {
  const asked = stampAskedOf(body);
  if (asked?.timemark && (kind === 'image' || kind === 'video') && file.size <= STAMP_MAX_BYTES) {
    const stamped = await stampedChatMedia({ bytes: await wholeBytes(file.source), mimeType: file.mimeType, fileName: file.fileName }, kind, asked, chatId);
    if (stamped) return { mimeType: stamped.mimeType, fileName: stamped.fileName, sizeBytes: stamped.bytes.length, source: { bytes: stamped.bytes }, stamped: true };
  }
  return { mimeType: trueImageMime(file.mimeType, await file.head()), fileName: file.fileName, sizeBytes: file.size, source: file.source, stamped: false };
}

/** A file on disk is streamed to storage; only an uploader without that way reads it whole. */
async function store(uploader: MediaUploader, chatId: string, kind: MediaKind, content: Pick<Stored, 'fileName' | 'mimeType' | 'sizeBytes' | 'source'>): Promise<UploadOutcome> {
  const base = { chatId, fileName: content.fileName, mimeType: content.mimeType, kind };
  if ('path' in content.source && uploader.uploadFile) return uploader.uploadFile({ ...base, filePath: content.source.path, sizeBytes: content.sizeBytes });
  return uploader.upload({ ...base, bytes: await wholeBytes(content.source) });
}

/** A sealed file keeps no name, shape or thumbnail: those travel inside the sealed text. */
function sealedMedia(stored: { storageName: string; url: string }, sizeBytes: number) {
  return { mediaId: stored.storageName, fileName: SEALED_NAME, sizeBytes, url: stored.url, mime: SEALED_MIME };
}

/** A video kept as its mp4 copy is an mp4, whatever the phone called the original. */
export function storedMime(storageName: string, sentMime: string): string {
  return sentMime.startsWith('video/') && /\.mp4$/i.test(storageName) ? 'video/mp4' : sentMime;
}

function plainMedia(uploaded: Extract<UploadOutcome, { ok: true }>['media'], content: Stored, body: Record<string, unknown>) {
  return {
    mediaId: uploaded.storageName,
    // The name the person sees on their phone, not the storage one.
    fileName: content.fileName,
    // What was stored: a heavy video is kept as its light copy (`videoCompact.ts`, José 12/12).
    sizeBytes: uploaded.sizeBytes || content.sizeBytes,
    // A voice note's real length: the remote m4a misreports it until it loads whole.
    durationMs: Number(body.durationMs) || undefined,
    // The photo's or video's shape (FL9): the bubble keeps it. Anything not a sane integer is ignored.
    width: dimensionValida(body.width),
    height: dimensionValida(body.height),
    onda: ondaValida(body.onda),
    // Sent together (pending 12): the same album id, and the chat draws one card.
    album: isAlbumId(body.albumId) ? body.albumId : undefined,
    // RELATIVE on purpose: resolved when served (`messageView`).
    thumbUrl: uploaded.thumbnailUrl,
    url: uploaded.url,
    pages: uploaded.pages,
    mime: storedMime(uploaded.storageName, content.mimeType),
    // The bubble crops a stamped shot from the bottom, where the stamp is (José 13/11).
    stamped: content.stamped ? true : undefined,
  };
}

/** The socket notice, the thread and the apps that listen: never for a duplicate. */
async function announce(result: Awaited<ReturnType<typeof sendMessage>>, chatId: string): Promise<void> {
  if (result.duplicate) return;
  await publicarMensaje(result.message, result.members);
  if (result.hilo && result.message.hiloDe !== undefined) notifyThread(chatId, result.message.hiloDe, result.hilo, result.members ?? []);
  void botsHearMessage(result.message, result.members ?? []).catch((error) => console.error('[bots] no se pudo avisar el archivo:', error?.message ?? error));
}

/**
 * A file sent from a client's «WhatsApp» tab (José 24/12): once the last of its batch is here, the server sends the
 * batch to that group. A retry hands it on again (the claim never sends twice); the upload never fails for it.
 */
async function handToWhatsapp(body: Record<string, unknown>, chatId: string, userId: Types.ObjectId, seq: number): Promise<void> {
  const upload = whatsappUploadOf(body);
  if (!upload) return;
  try {
    const { whatsappUploadLanded } = await import('./bots/clientWhatsapp.js');
    await whatsappUploadLanded(chatId, userId, seq, upload);
  } catch (error) {
    console.error('[client-whatsapp] no se pudo pasar el archivo al grupo:', error instanceof Error ? error.message : error);
  }
}

const storageFailure = (uploaded: Extract<UploadOutcome, { ok: false }>): PublishAnswer =>
  // «Could not ask» (503, retried by the app) is not «they said no» (502).
  uploaded.codigo !== 'rechazado' ? answer(503, 'No se pudo subir ahora. Inténtalo de nuevo.') : answer(502, 'El archivo no se pudo guardar.');

type Publish = { body: Record<string, unknown>; userId: Types.ObjectId; file: IncomingFile; uploader: MediaUploader };

async function storeAndSend(params: Publish, sealed: Extract<SealedUpload, { ok: true }> | null, kind: MediaKind): Promise<PublishAnswer> {
  const { body, userId, file, uploader } = params;
  const chatId = String(body.chatId);
  const content: Stored = sealed ? { mimeType: SEALED_MIME, fileName: SEALED_NAME, sizeBytes: file.size, source: file.source, stamped: false } : await contentOf(file, kind, body, chatId);
  // As a plain file: no thumbnail is tried on bytes nobody can read here.
  const uploaded = await store(uploader, chatId, sealed ? 'file' : kind, content);
  if (!uploaded.ok) return storageFailure(uploaded);
  const media = sealed ? sealedMedia(uploaded.media, file.size) : plainMedia(uploaded.media, content, body);
  const caption = typeof body.caption === 'string' ? body.caption.trim() : undefined;
  const result = await sendMessage({ chatId, senderId: userId, clientKey: String(body.clientKey), kind, ...messageTargetOf(body), ...(sealed ? { envelope: sealed.envelope } : { body: caption }), media });
  await announce(result, chatId);
  if (!sealed) await handToWhatsapp(body, chatId, userId, result.message.seq);
  // In the socket's shape (absolute URLs): the app paints the confirmed message with this.
  return { status: 201, body: { message: toClientMessage(result.message), duplicate: result.duplicate, url: toAbsoluteMediaUrl(uploaded.media.url), thumbnailUrl: toAbsoluteMediaUrl(uploaded.media.thumbnailUrl ?? '') } };
}

/** The retry (the phone never saw the answer) is recognised BEFORE storing: otherwise the file stayed an orphan. */
export async function duplicateAnswer(body: Record<string, unknown>, userId: Types.ObjectId): Promise<PublishAnswer | null> {
  const previous = await mensajePropioPorClave({ chatId: String(body.chatId), senderId: userId, clientKey: String(body.clientKey) });
  if (!previous) return null;
  await handToWhatsapp(body, String(body.chatId), userId, previous.seq);
  return { status: 200, body: { message: toClientMessage(previous), duplicate: true, url: toAbsoluteMediaUrl(previous.media?.url ?? ''), thumbnailUrl: toAbsoluteMediaUrl(previous.media?.thumbUrl ?? '') } };
}

/** The whole step: checks, storage and message. The caller only writes the answer. */
export async function publishChatFile(params: Publish): Promise<PublishAnswer> {
  const { body, userId, file } = params;
  if (!body.chatId || !body.clientKey) return answer(400, 'Faltan datos para subir el archivo.');
  const sealed = parseSealedUpload(body);
  if (sealed && !sealed.ok) return answer(400, sealed.message);
  const validation = validationOf(file, sealed);
  if (!validation.ok) return answer(413, validation.reason);
  try {
    const duplicate = await duplicateAnswer(body, userId);
    if (duplicate) return duplicate;
    // Checked BEFORE storing anything: a plain photo in a secret chat used to be stored and then refused.
    const problem = await chatProblem(String(body.chatId), userId, Boolean(sealed));
    if (problem) return answer(problem.status, problem.message);
    return await storeAndSend(params, sealed, validation.kind);
  } catch (error) {
    if (error instanceof ForbiddenChatError) return answer(403, error.message);
    throw error;
  }
}

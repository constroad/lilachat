import { FileStore } from '@tus/file-store';
import { Server, type Upload } from '@tus/server';
import { Router, type Request, type Response } from 'express';
import { open } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MAX_UPLOAD_BYTES, RESUMABLE_UPLOAD_PATH, declaredSizeCeiling, uploadSizeProblem } from '@lilachat/shared';
import { memberProblem } from './mediaPublish.js';
import { asyncRoute, requireSession } from './requireSession.js';

/**
 * Chat files arrive here in resumable pieces (José 30/11): `@tus/server` with
 * its file store, behind our session. Each upload belongs to whoever created
 * it, for one chat they are a member of; nobody else can read its state, add a
 * piece or turn it into a message.
 *
 * The pieces wait OUTSIDE the media disk on purpose: creating a folder under
 * `CHAT_STORAGE_ROOT` at boot would write on the startup disk when the USB is
 * not mounted (`mediaDisk.ts`). When the upload is finished, `mediaPublish`
 * streams it into the media disk and this copy is removed.
 */
const UPLOAD_EXPIRY_MS = 24 * 60 * 60 * 1000;
const CLEANUP_EVERY_MS = 60 * 60 * 1000;
const HEAD_BYTES = 4096;
const OWNER_KEY = 'userId';

export type FinishedUpload = { id: string; size: number; path: string; chatId: string; clientKey: string };
export type ResumableUploads = {
  router: Router;
  /** The finished upload this person made for this chat and key; null when it is not theirs, not finished or gone. */
  finished(id: string, owner: { userId: string; chatId: string; clientKey: string }): Promise<FinishedUpload | null>;
  remove(id: string): Promise<void>;
};

/** Where the pieces wait: `CHAT_UPLOAD_TMP` or the system's temporary folder. */
export const uploadDirectory = (): string => process.env.CHAT_UPLOAD_TMP || path.join(os.tmpdir(), 'lilachat-subidas');

const SAFE_ID = /^[a-f0-9]{16,64}$/;
const metadataText = (upload: Upload, key: string): string => String(upload.metadata?.[key] ?? '');
const sessionUser = (req: unknown): string => String((req as Request).session?.userId ?? '');

/** tus `Upload-Metadata`: `key base64,key base64`. */
function parseMetadata(header: unknown): Record<string, string> {
  const entries = String(header ?? '').split(',').map((pair) => pair.trim().split(' '));
  return Object.fromEntries(entries.filter(([key]) => key).map(([key, value]) => [key, Buffer.from(value ?? '', 'base64').toString('utf8')]));
}

/** Before tus creates anything: a size within the ceiling, and a chat this person is in. */
async function creationGuard(req: Request, res: Response, next: () => void): Promise<void> {
  const metadata = parseMetadata(req.headers['upload-metadata']);
  const size = Number(req.headers['upload-length']);
  if (req.headers['upload-length'] === undefined) return void res.status(400).json({ message: 'Falta el tamaño del archivo.' });
  const problem = uploadSizeProblem(size, declaredSizeCeiling(MAX_UPLOAD_BYTES, metadata.sealed === '1'));
  if (problem) return void res.status(size > 0 ? 413 : 400).json({ message: problem });
  if (!metadata.clientKey) return void res.status(400).json({ message: 'Faltan datos para subir el archivo.' });
  const notMember = await memberProblem(String(metadata.chatId ?? ''), req.session!.userId);
  if (notMember) return void res.status(notMember.status).json({ message: notMember.message });
  next();
}

function buildTusServer(store: FileStore): Server {
  return new Server({
    path: RESUMABLE_UPLOAD_PATH,
    datastore: store,
    // Behind Cloudflare the host it sees is not the one the phone used: the client puts its own.
    relativeLocation: true,
    maxSize: declaredSizeCeiling(MAX_UPLOAD_BYTES, true),
    async onUploadCreate(req, res, upload) {
      return { res, metadata: { ...upload.metadata, [OWNER_KEY]: sessionUser(req) } };
    },
    async onIncomingRequest(req, _res, id) {
      if (req.method === 'POST') return;
      const upload = await store.getUpload(id).catch(() => null);
      if (!upload || metadataText(upload, OWNER_KEY) !== sessionUser(req)) throw { status_code: 404, body: '{"message":"Esa subida no existe."}' };
    },
  });
}

/** The first bytes of a finished upload: they say what an image really is. */
export async function headOf(filePath: string): Promise<Buffer> {
  const handle = await open(filePath, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export function buildResumableUploads(options: { directory?: string; cleanup?: boolean } = {}): ResumableUploads {
  const directory = options.directory ?? uploadDirectory();
  const store = new FileStore({ directory, expirationPeriodInMilliseconds: UPLOAD_EXPIRY_MS });
  const tus = buildTusServer(store);
  // Pieces of an upload nobody finished leave after a day; the timer never keeps the process up.
  if (options.cleanup !== false) setInterval(() => void tus.cleanUpExpiredUploads().catch(() => undefined), CLEANUP_EVERY_MS).unref();
  const router = Router();
  router.use(requireSession);
  router.post('/', asyncRoute(creationGuard));
  router.all(['/', '/:id'], (req, res) => void tus.handle(req, res));
  return {
    router,
    async finished(id, owner) {
      if (!SAFE_ID.test(id)) return null;
      const upload = await store.getUpload(id).catch(() => null);
      if (!upload || upload.size === undefined || upload.offset !== upload.size) return null;
      const matches = metadataText(upload, OWNER_KEY) === owner.userId && metadataText(upload, 'chatId') === owner.chatId && metadataText(upload, 'clientKey') === owner.clientKey;
      return matches ? { id, size: upload.size, path: path.join(directory, id), chatId: owner.chatId, clientKey: owner.clientKey } : null;
    },
    remove: (id) => store.remove(id).catch(() => undefined),
  };
}

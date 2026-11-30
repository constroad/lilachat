import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { UPLOAD_GONE_STATUS } from '@lilachat/shared';
import type { MediaUploader } from './mediaClient.js';
import { defaultMediaUploader } from './localMediaUploader.js';
import { asyncRoute, requireSession } from './requireSession.js';
import { duplicateAnswer, publishChatFile, type IncomingFile } from './mediaPublish.js';
import { headOf, type ResumableUploads } from './mediaTus.js';

/**
 * A chat file becomes a message (`mediaPublish.ts`), by two doors:
 *
 * - `POST /complete`: the file already went up in resumable pieces
 *   (`/api/media/tus`, José 30/11). Every app and web from now on.
 * - `POST /` multipart: the apps installed before, which send the whole file in
 *   one request. It stays in MEMORY with the ceiling those apps check
 *   themselves; a bigger file goes by the resumable door, never through RAM.
 */
export const LEGACY_MULTIPART_MAX_BYTES = 100 * 1024 * 1024;
const LEGACY_TOO_BIG = 'Ese archivo pesa más de 100 MB. Actualiza Lilachat para enviar archivos de hasta 1 GB.';

const upload = multer({
  storage: multer.memoryStorage(),
  // busboy reads a filename as latin1 unless told: «Ríos» was kept as «RÃos» (E2E 17/11).
  defParamCharset: 'utf8',
  limits: { fileSize: LEGACY_MULTIPART_MAX_BYTES },
});

/** Over the old ceiling, said as it is: the installed app that sent it needs the update. */
function legacyFile(req: Request, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return void res.status(413).json({ message: LEGACY_TOO_BIG });
    next(error);
  });
}

const fromMulter = (file: Express.Multer.File): IncomingFile => ({
  size: file.size,
  mimeType: file.mimetype,
  fileName: file.originalname,
  head: async () => file.buffer,
  source: { bytes: file.buffer },
});

const bodyOf = (req: Request): Record<string, unknown> => (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {});

async function legacyUpload(req: Request, res: Response, uploader: MediaUploader): Promise<void> {
  if (!req.file) return void res.status(400).json({ message: 'Faltan datos para subir el archivo.' });
  const published = await publishChatFile({ body: bodyOf(req), userId: req.session!.userId, file: fromMulter(req.file), uploader });
  res.status(published.status).json(published.body);
}

/** No pieces: a retry of a message already made (its pieces were removed) gets that message; anything else uploads again. */
async function answerWithoutPieces(req: Request, res: Response, body: Record<string, unknown>): Promise<void> {
  const duplicate = body.chatId && body.clientKey ? await duplicateAnswer(body, req.session!.userId) : null;
  if (duplicate) return void res.status(duplicate.status).json(duplicate.body);
  res.status(UPLOAD_GONE_STATUS).json({ message: 'La subida ya no está en el servidor. Se envía de nuevo.' });
}

/** A finished resumable upload of this person, for this chat and key, turned into the message. */
async function completeUpload(req: Request, res: Response, uploader: MediaUploader, uploads: ResumableUploads): Promise<void> {
  const body = bodyOf(req);
  const owner = { userId: String(req.session!.userId), chatId: String(body.chatId ?? ''), clientKey: String(body.clientKey ?? '') };
  const finished = await uploads.finished(String(body.uploadId ?? ''), owner);
  if (!finished) return void (await answerWithoutPieces(req, res, body));
  const file: IncomingFile = { size: finished.size, mimeType: String(body.mimeType ?? ''), fileName: String(body.fileName ?? ''), head: () => headOf(finished.path), source: { path: finished.path } };
  const published = await publishChatFile({ body, userId: req.session!.userId, file, uploader });
  // Stored, or refused for good: the pieces are no use any more. A busy storage keeps them for the retry.
  if (published.status !== 503) await uploads.remove(finished.id);
  res.status(published.status).json(published.body);
}

export function buildMediaRouter(uploader: MediaUploader = defaultMediaUploader(), uploads?: ResumableUploads): Router {
  const router = Router();
  router.use(requireSession);
  router.post('/', legacyFile, asyncRoute((req, res) => legacyUpload(req, res, uploader)));
  if (uploads) router.post('/complete', asyncRoute((req, res) => completeUpload(req, res, uploader, uploads)));
  return router;
}

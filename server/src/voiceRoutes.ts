import { randomUUID } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { Types } from 'mongoose';
import { DICTATION_MAX_BYTES, DICTATION_TEXT, dictationRefusal } from '@lilachat/shared';
import { canListenWithAgentes, listenWithAgentes, type HeardOutcome, type VoiceListener } from './agentesListen.js';
import { ChatModel } from './chatModels.js';
import { asyncRoute, requireSession } from './requireSession.js';

/**
 * A voice note as words for its own author (José 17/12). Nothing is stored here: the audio lives in memory for this
 * request. A secret chat is refused: its voice would leave the encryption.
 */
const WINDOW_MS = 60_000;
/** Talking with Lila is a turn every few seconds; agentes hears one at a time. */
const MAX_PER_WINDOW = 20;
const asked = new Map<string, number[]>();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: DICTATION_MAX_BYTES + 1, files: 1 } });
const AUDIO = /^audio\/[\w.+-]+$/;
const SAFE_EXTENSION = /\.(m4a|mp4|webm|ogg|aac|wav)$/i;

/** The file, or our own words when it is too heavy. */
function audioFile(req: Request, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return void res.status(413).json({ message: DICTATION_TEXT.tooLong });
    next(error);
  });
}

function allowed(userId: string, now = Date.now()): boolean {
  const recent = (asked.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  const fits = recent.length < MAX_PER_WINDOW;
  asked.set(userId, fits ? [...recent, now] : recent);
  return fits;
}
export const resetVoiceLimits = (): void => asked.clear();

const REFUSALS: Record<Extract<HeardOutcome, { ok: false }>['reason'], { status: number; message: string }> = {
  unavailable: { status: 503, message: DICTATION_TEXT.failed },
  busy: { status: 429, message: 'Hay muchas notas en espera. Prueba en un minuto.' },
  refused: { status: 422, message: DICTATION_TEXT.failed },
};

async function chatRefusal(chatId: unknown, userId: Types.ObjectId): Promise<{ status: number; message: string } | null> {
  const chat = Types.ObjectId.isValid(String(chatId)) ? await ChatModel.findOne({ _id: String(chatId), 'members.userId': userId }).select('encrypted').lean<{ encrypted?: boolean } | null>() : null;
  if (!chat) return { status: 403, message: 'No eres parte de este chat.' };
  return chat.encrypted ? { status: 409, message: DICTATION_TEXT.secret } : null;
}

export function buildVoiceRouter(listen: VoiceListener = listenWithAgentes, canListen: (userId: string) => Promise<boolean> = canListenWithAgentes): Router {
  const router = Router();
  router.use(requireSession);
  router.get('/kinds', asyncRoute(async (req, res) => {
    res.json({ kinds: (await canListen(String(req.session!.userId))) ? ['audio', 'text'] : ['audio'] });
  }));
  router.post('/transcribe', audioFile, asyncRoute(async (req, res) => {
    const { userId } = req.session!;
    const { chatId, ms } = (req.body ?? {}) as { chatId?: unknown; ms?: unknown };
    const refused = await chatRefusal(chatId, userId);
    if (refused) return void res.status(refused.status).json({ message: refused.message });
    const length = Number(ms);
    if (!req.file?.size || !AUDIO.test(req.file.mimetype) || !(length > 0)) return void res.status(400).json({ message: 'Falta el audio.' });
    const tooLong = dictationRefusal({ ms: length, bytes: req.file.size });
    if (tooLong) return void res.status(413).json({ message: tooLong });
    if (!allowed(String(userId))) return void res.status(429).json({ message: 'Son muchas notas seguidas. Prueba en un minuto.' });
    const fileName = `nota${SAFE_EXTENSION.exec(req.file.originalname)?.[0] ?? '.m4a'}`;
    const heard = await listen({ audio: req.file.buffer, fileName, ms: length, userId: String(userId), requestId: randomUUID() });
    if (!heard.ok) return void res.status(REFUSALS[heard.reason].status).json({ message: REFUSALS[heard.reason].message });
    res.set('Cache-Control', 'no-store').json({ text: heard.text });
  }));
  return router;
}

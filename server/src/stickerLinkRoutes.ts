import { createHmac, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Router, type Response } from 'express';
import { stickerLinkClipOf, stickerLinkRefusalText, stickerLinkSourceOf, STICKER_LINK_PROGRESS_EVENT, type StickerLinkErrorCode } from '@lilachat/shared';
import { crearLimiteDeIntentos } from './limiteDeIntentos.js';
import { emitToMembers } from './reparto.js';
import { asyncRoute, requireSession } from './requireSession.js';
import { resolveJwtSecret } from './sessions.js';
import { StickerLinkJobs } from './stickerLinkJobs.js';
import { runTool, type ToolRunner } from './stickerLinkTools.js';
import { FRAMES_FOLDER, PREVIEW_FILE } from './stickerLinkWork.js';

/**
 * A sticker from a video link (José 06/12, spec `STICKER-DESDE-ENLACE`):
 * `POST /sticker-links` answers 202 with a job, whose progress goes to the
 * person's socket room and by `GET`. The preview, its filmstrip and the clip
 * are read by signed addresses (30 min): a `<video src>` sends no header.
 */
const TOKEN_TTL_MS = 30 * 60_000;
const JOB_ID = /^[a-f0-9]{24}$/;
const CLIP_ID = /^[a-f0-9]{16}$/;
const MAX_FRAME = 10_000;
/** Cutting is cheap but not free: 30 clips per 10 minutes per person. */
const CLIPS_PER_WINDOW = 30;
const CLIP_WINDOW_MS = 10 * 60_000;
const FILE_CACHE = 'private, max-age=1800';

const signingKey = () => createHmac('sha256', resolveJwtSecret()).update('lilachat:sticker-links').digest();
const signatureOf = (payload: string) => createHmac('sha256', signingKey()).update(payload).digest('base64url');

/** A token for every file of one job, until `now + 30 min`. */
export function signStickerLinkToken(jobId: string, now = Date.now()): string {
  const payload = Buffer.from(`${jobId}:${now + TOKEN_TTL_MS}`).toString('base64url');
  return `${payload}.${signatureOf(payload)}`;
}

/** 404 for a forged token or one of another job, 410 once it expired. */
export function verifyStickerLinkToken(token: string, jobId: string, now = Date.now()): 'ok' | 404 | 410 {
  const [payload = '', signature = ''] = token.split('.');
  const expected = signatureOf(payload);
  if (!signature || signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return 404;
  const [signedJob = '', expires] = Buffer.from(payload, 'base64url').toString('utf8').split(':');
  if (signedJob !== jobId) return 404;
  return Number(expires) < now ? 410 : 'ok';
}

const refuse = (res: Response, status: number, code: StickerLinkErrorCode) => void res.status(status).json({ code, message: stickerLinkRefusalText(code) });

export type StickerLinkRouterDeps = { run?: ToolRunner; root?: string; now?: () => number; log?: (line: string) => void; notify?: (userId: string, frame: object) => void };

function jobRoutes(router: Router, jobs: StickerLinkJobs, now: () => number): void {
  router.post('/sticker-links', requireSession, asyncRoute(async (req, res) => {
    const source = stickerLinkSourceOf(String(req.body?.url ?? ''));
    if (!source) return refuse(res, 400, 'unsupported');
    const started = await jobs.start(String(req.session!.userId), source);
    if (!started.ok) return refuse(res, started.status, started.code);
    res.status(202).json({ job: started.view });
  }));

  router.get('/sticker-links/:jobId', requireSession, (req, res) => {
    const view = jobs.view(String(req.params.jobId), String(req.session!.userId));
    if (!view) return refuse(res, 404, 'expired');
    res.json({ job: view });
  });

  router.delete('/sticker-links/:jobId', requireSession, (req, res) => {
    jobs.cancel(String(req.params.jobId), String(req.session!.userId));
    res.status(204).end();
  });

  const clipLimit = crearLimiteDeIntentos({ maximo: CLIPS_PER_WINDOW, ventanaMs: CLIP_WINDOW_MS, ahora: now });
  router.post('/sticker-links/:jobId/clip', requireSession, asyncRoute(async (req, res) => {
    const jobId = String(req.params.jobId);
    const me = String(req.session!.userId);
    const preview = jobs.view(jobId, me)?.preview;
    if (!preview) return refuse(res, 404, 'expired');
    const clip = stickerLinkClipOf(req.body, preview.durationMs);
    if (!clip) return void res.status(400).json({ message: 'Elige un tramo de medio segundo a 6 segundos.' });
    if (!clipLimit.permitir(me)) return refuse(res, 429, 'rate');
    const cut = await jobs.clip(jobId, me, clip);
    if (!cut.ok) return cut.status === 500 ? refuse(res, 500, 'failed') : refuse(res, cut.status, 'expired');
    res.status(201).json({ url: `/api/sticker-links/${jobId}/clips/${cut.clipId}.mp4?t=${signStickerLinkToken(jobId, now())}`, durationMs: clip.endMs - clip.startMs });
  }));
}

/** The signed files: Range comes from `sendFile` (200/206), a gone preview is 410. */
function fileRoutes(router: Router, jobs: StickerLinkJobs, now: () => number): void {
  const send = (res: Response, jobId: string, token: unknown, file: (dir: string) => string | null, type: string) => {
    if (!JOB_ID.test(jobId)) return void res.status(404).end();
    const verdict = verifyStickerLinkToken(String(token ?? ''), jobId, now());
    if (verdict !== 'ok') return void res.status(verdict).end();
    const entry = jobs.previewOf(jobId);
    const path = entry ? file(entry.dir) : null;
    if (!path) return void res.status(410).end();
    res.sendFile(path, { headers: { 'Content-Type': type, 'Cache-Control': FILE_CACHE }, dotfiles: 'deny' }, (error) => {
      if (error && !res.headersSent) res.status(410).end();
    });
  };

  router.get('/sticker-links/:jobId/preview.mp4', (req, res) => send(res, String(req.params.jobId), req.query.t, (dir) => join(dir, PREVIEW_FILE), 'video/mp4'));
  router.get('/sticker-links/:jobId/frames/:frame.jpg', (req, res) => {
    const frame = Number(req.params.frame);
    const valid = Number.isInteger(frame) && frame >= 1 && frame <= MAX_FRAME;
    send(res, String(req.params.jobId), req.query.t, (dir) => (valid ? join(dir, FRAMES_FOLDER, `${frame}.jpg`) : null), 'image/jpeg');
  });
  router.get('/sticker-links/:jobId/clips/:clipId.mp4', (req, res) => {
    const clipId = String(req.params.clipId);
    const entry = jobs.previewOf(String(req.params.jobId));
    const valid = CLIP_ID.test(clipId) && entry !== null && jobs.isClipOf(entry, clipId);
    send(res, String(req.params.jobId), req.query.t, (dir) => (valid ? join(dir, `clip-${clipId}.mp4`) : null), 'video/mp4');
  });
}

/** Mounted on `/api`. Tests pass a fake runner and their own folder. */
export function buildStickerLinkRouter(deps: StickerLinkRouterDeps = {}): Router {
  const router = Router();
  const now = deps.now ?? Date.now;
  const notify = deps.notify ?? ((userId: string, frame: object) => emitToMembers([userId], STICKER_LINK_PROGRESS_EVENT, frame));
  const jobs = new StickerLinkJobs({
    run: deps.run ?? runTool,
    root: deps.root ?? join(tmpdir(), 'lilachat-sticker-links'),
    now,
    ...(deps.log ? { log: deps.log } : {}),
    notify: (userId, view) => notify(userId, { job: view }),
    addresses: (jobId) => {
      const token = signStickerLinkToken(jobId, now());
      return { videoUrl: `/api/sticker-links/${jobId}/preview.mp4?t=${token}`, framesUrl: `/api/sticker-links/${jobId}/frames/{n}.jpg?t=${token}` };
    },
  });
  jobRoutes(router, jobs, now);
  fileRoutes(router, jobs, now);
  return router;
}

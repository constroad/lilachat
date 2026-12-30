import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { mimeOf, thumbCandidates, type ServiceFile } from '@lilachat/shared';
import type { Disco } from './disco.js';
import { mediaRoot, ownMediaBase } from './mediaDisk.js';
import { MAX_PDF_BYTES, pdfPreviewJpeg } from './pdfThumbnail.js';
import { resolveJwtSecret } from './sessions.js';

/**
 * Page 1 of a Drive PDF as its tile (José 30/12, Aucallama and Pachacamac: black boxes). Portal stores the PDF itself
 * as `thumbnailUrl` while it has no preview, so a report PDF never had a picture. The files list gives such a PDF a
 * link this server signed; the first view draws page 1 (pdf.js, as the chat's PDF card), keeps it on our disk and
 * serves it for a year. Only Portal's own files (lila) are fetched, and never a redirect.
 */
export const DRIVE_PREVIEW_PATH = '/media/drive-preview/';
const PREVIEW_FOLDER = 'drive-previews';
const KEY_LENGTH = 32;
const KEY_PATTERN = /^[a-f0-9]{32}$/;
const PORTAL_SOURCES = ['https://lila.constroad.com/files/companies/'];
/** The E2E's made-up Portal (`scripts/e2eDispatchFetch.mjs` brings it back to the harness); never in production. */
const QA_SOURCES = ['https://qa-portal.constroad.com/'];
const FETCH_TIMEOUT_MS = 20_000;
const RENDERS_AT_ONCE = 2;
const FAILED_RETRY_MS = 60 * 60 * 1000;
const YEAR_S = 31_536_000;
const RETRY_AFTER_S = '10';
const PDF_MAGIC = '%PDF-';

const sources = () => (process.env.NODE_ENV === 'production' ? PORTAL_SOURCES : [...PORTAL_SOURCES, ...QA_SOURCES]);
const isPreviewSource = (url: string): boolean => sources().some((prefix) => url.startsWith(prefix)) && !/\/\.\.?(\/|$)/.test(url);
const signingKey = () => createHmac('sha256', resolveJwtSecret()).update('lilachat:drive-previews').digest();
/** The file and its version: a PDF saved again under the same link gets another key, so an old page never stays. */
const keyOf = (url: string, version: string) => createHmac('sha256', signingKey()).update(`${url}\n${version}`).digest('hex').slice(0, KEY_LENGTH);

/** Our signed preview link for a PDF Portal left without a picture; `null` for anything else. */
export function drivePreviewUrl(file: ServiceFile): string | null {
  const isPdf = mimeOf(file) === 'application/pdf';
  if (!isPdf || thumbCandidates(file).length || !isPreviewSource(file.url)) return null;
  const version = file.modifiedAt ?? '';
  return `${ownMediaBase()}${DRIVE_PREVIEW_PATH}${keyOf(file.url, version)}?u=${encodeURIComponent(file.url)}&v=${encodeURIComponent(version)}`;
}

/** The files list as the clients get it: a PDF without a real thumbnail points at our preview. */
export function withDrivePreviews(files: ServiceFile[]): ServiceFile[] {
  return files.map((file) => {
    const preview = drivePreviewUrl(file);
    return preview ? { ...file, thumbUrl: preview } : file;
  });
}

/** The source of a preview request, only when this server signed that exact link. */
function previewSourceOf(key: string, source: unknown, version: unknown): string | null {
  if (!KEY_PATTERN.test(key) || typeof source !== 'string' || !isPreviewSource(source)) return null;
  const expected = Buffer.from(keyOf(source, typeof version === 'string' ? version : ''));
  return timingSafeEqual(expected, Buffer.from(key)) ? source : null;
}

/** Portal's PDF, at most the size pdf.js draws; `null` when it does not come, is too big or is not a PDF. */
async function fetchPdf(url: string): Promise<Buffer | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: 'error' });
    if (!response.ok || Number(response.headers.get('content-length')) > MAX_PDF_BYTES) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length <= MAX_PDF_BYTES && bytes.subarray(0, PDF_MAGIC.length).toString('latin1') === PDF_MAGIC ? bytes : null;
  } catch (error) {
    console.warn(`[drive-preview] PDF not fetched: ${(error as Error).message}`);
    return null;
  }
}

export type DrivePreviewDeps = { disk: () => Disco | null; fetchSource?: (url: string) => Promise<Buffer | null>; render?: (bytes: Buffer) => Promise<Buffer | null> };

/** At most `limit` at once; the rest wait their turn (a mosaic asks for a dozen together). */
function turns(limit: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (running >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    running += 1;
    try {
      return await work();
    } finally {
      running -= 1;
      waiting.shift()?.();
    }
  };
}

/** Draws and keeps one preview; the same key asked twice shares the work, a failure waits an hour to try again. */
function previewMaker(deps: DrivePreviewDeps) {
  const fetchSource = deps.fetchSource ?? fetchPdf;
  const render = deps.render ?? pdfPreviewJpeg;
  const inTurn = turns(RENDERS_AT_ONCE);
  const running = new Map<string, Promise<Buffer | null>>();
  const failedAt = new Map<string, number>();
  const make = async (source: string, target: string): Promise<Buffer | null> => {
    const bytes = await fetchSource(source);
    const jpeg = bytes ? await render(bytes) : null;
    if (!jpeg) return null;
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(`${target}.tmp`, jpeg);
    await rename(`${target}.tmp`, target);
    return jpeg;
  };
  return (key: string, source: string, target: string): Promise<Buffer | null> => {
    if (Date.now() - (failedAt.get(key) ?? 0) < FAILED_RETRY_MS) return Promise.resolve(null);
    const pending = running.get(key) ?? inTurn(() => make(source, target)).catch(() => null);
    running.set(key, pending);
    return pending.then((jpeg) => {
      running.delete(key);
      if (!jpeg) failedAt.set(key, Date.now());
      return jpeg;
    });
  };
}

/** `GET /media/drive-preview/<key>?u=<Portal's PDF>&v=<its modifiedAt>`. Without the disk: 503, never a 404 that sticks. */
export function buildDrivePreviewRouter(deps: DrivePreviewDeps): Router {
  const router = Router();
  const preview = previewMaker(deps);
  router.get('/:key', async (req, res) => {
    const key = req.params.key ?? '';
    const source = previewSourceOf(key, req.query.u, req.query.v);
    const disk = deps.disk();
    if (!source || !disk) return void res.status(404).end();
    if ((await disk.estado()) !== 'montado') return void res.setHeader('Retry-After', RETRY_AFTER_S).status(503).end();
    const target = path.join(disk.raiz, PREVIEW_FOLDER, `${key}.jpg`);
    const jpeg = (await readFile(target).catch(() => null)) ?? (await preview(key, source, target));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!jpeg) return void res.setHeader('Cache-Control', 'no-store').status(404).end();
    res.type('image/jpeg').setHeader('Cache-Control', `public, max-age=${YEAR_S}, immutable`);
    res.send(jpeg);
  });
  return router;
}

/** Previews only where there is a disk to keep them. */
export const drivePreviewsOn = (): boolean => mediaRoot() !== null;

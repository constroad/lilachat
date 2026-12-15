import path from 'node:path';
import { Router } from 'express';
import { readableFileName } from '@lilachat/shared';
import type { Disco } from './disco.js';
import { safeRelative } from './mediaDisk.js';

const RETRY_AFTER_ABSENT_S = '5';
const RETRY_AFTER_HUNG_S = '10';
const YEAR_S = 31_536_000;
/**
 * Types a browser would RUN if opened from our origin (audit 15/12/2026): an uploaded `.html` or `.svg`
 * could read the session cookie's answer and take the account. They are sandboxed and downloaded.
 */
const ACTIVE_EXTENSIONS = new Set(['.html', '.htm', '.xhtml', '.shtml', '.svg', '.svgz', '.xml', '.xsl', '.js', '.mjs']);
const ACTIVE_CONTENT_POLICY = "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'";

/** Folders of the same disk that are not chat media: the OTA store is read through `/api/ota` only. */
const NOT_MEDIA_PREFIXES = ['ota/'];

const isMedia = (relative: string): boolean => !NOT_MEDIA_PREFIXES.some((prefix) => relative.startsWith(prefix));
const isActiveContent = (relative: string): boolean => ACTIVE_EXTENSIONS.has(path.extname(relative).toLowerCase());

function decodedPath(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/**
 * `GET /media/<path>`: our files, public like lila's `/files/` were (the names
 * carry a hash, so they cannot be guessed), with Range for videos and a year of
 * cache because a name never changes its content. Without the disk the answer
 * is 503 with `Retry-After`, never 404: a 404 would leave the photo broken for
 * good after a restart (lilafotos' 415, `deploy-mini` §7.16).
 */
export function buildMediaServeRouter(disk: () => Disco | null): Router {
  const router = Router();
  router.get('/*', async (req, res) => {
    const decoded = decodedPath(req.path);
    const relative = decoded === null ? null : safeRelative(decoded);
    const current = disk();
    if (!relative || !isMedia(relative) || !current) return void res.status(404).end();
    const state = await current.estado();
    if (state !== 'montado') {
      res.setHeader('Retry-After', state === 'ausente' ? RETRY_AFTER_ABSENT_S : RETRY_AFTER_HUNG_S);
      return void res.status(503).json({ motivo: state === 'ausente' ? 'disco_ausente' : 'disco_colgado' });
    }
    // `?download=<name>` (José 17/11): a download with the name it was sent with, not the stored one, for the
    // APK's «Descargar» (the phone's own downloader) and the web's link.
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (typeof req.query.download === 'string' && req.query.download) res.attachment(readableFileName(req.query.download));
    else if (isActiveContent(relative)) res.attachment(path.basename(relative));
    if (isActiveContent(relative)) res.setHeader('Content-Security-Policy', ACTIVE_CONTENT_POLICY);
    res.sendFile(path.join(current.raiz, relative), { acceptRanges: true, maxAge: YEAR_S * 1000, immutable: true, dotfiles: 'deny' }, (error) => {
      if (error && !res.headersSent) res.status(404).end();
    });
  });
  return router;
}

import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { esDispositivoVinculado } from '@lilachat/shared';

/**
 * The trace of a slow opening of the web (José 17/12: 40 s to show the chats on his phone, and nothing said
 * where). Without a session too: the slow case is often the one whose session does not renew. One line in the
 * log with the times, the bundle and whether the browser was linked by QR; never a user, a name or a device.
 */
const KNOWN_MARKS = new Set(['renewal-asked', 'renewal-ok', 'renewal-failed', 'base-disk', 'base-memory', 'socket', 'list-fetched', 'list-failed', 'list-saved', 'rows', 'space-list', 'messages', 'messages-saved', 'hidden', 'visible']);
const MAX_MS = 10 * 60_000;
const BUILD = /^[0-9a-f]{6,40}$/;
/** Per IP and minute: a page sends one; more is noise or abuse. */
const PER_MINUTE = 6;
const MINUTE_MS = 60_000;

/** Only the known marks with a sane time, the bundle's sha and the two flags; anything else is dropped. PURE. */
export function bootTraceLine(body: unknown): string | null {
  const sent = (body ?? {}) as { marks?: unknown; standalone?: unknown; build?: unknown; linked?: unknown };
  if (!sent.marks || typeof sent.marks !== 'object') return null;
  const marks = Object.entries(sent.marks as Record<string, unknown>)
    .filter(([name, at]) => KNOWN_MARKS.has(name) && typeof at === 'number' && Number.isFinite(at) && at >= 0 && at <= MAX_MS)
    .map(([name, at]) => `${name}:${Math.round(at as number)}`);
  if (!marks.length) return null;
  const build = typeof sent.build === 'string' && BUILD.test(sent.build) ? sent.build.slice(0, 8) : '?';
  return `[web-boot] user=anon build=${build} pwa=${sent.standalone === true ? 1 : 0} linked=${sent.linked === true ? 1 : 0} ${marks.join(' ')}`;
}

/** How many lines each IP left this minute. */
export function createRateGate(limit = PER_MINUTE, windowMs = MINUTE_MS, now: () => number = Date.now) {
  const seen = new Map<string, { since: number; count: number }>();
  return (ip: string): boolean => {
    const at = now();
    const entry = seen.get(ip);
    if (!entry || at - entry.since >= windowMs) {
      if (seen.size > 5_000) seen.clear();
      seen.set(ip, { since: at, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  };
}

/** `POST /api/boot-trace`: public, a body of 1 KB at most. Always 204: the page does not wait for it. */
export function buildBootTraceRouter(): Router {
  const router = express.Router();
  const allowed = createRateGate();
  router.post('/', express.json({ limit: '1kb' }), (req, res) => {
    const line = allowed(req.ip ?? '') ? bootTraceLine(req.body) : null;
    if (line) console.info(line);
    res.status(204).end();
  });
  return router;
}

/** Past this, a renewal or the chat list is worth a line. */
const SLOW_MS = 2_000;

/** What `slowRequestLine` reads of a finished request. */
export type FinishedRequest = { method: string; path: string; status: number; ms: number; linked: boolean };

/** A line for a renewal or a chat list that was slow or did not end in 2xx; `null` otherwise. PURE. */
export function slowRequestLine(done: FinishedRequest): string | null {
  if (done.status >= 200 && done.status < 300 && done.ms <= SLOW_MS) return null;
  return `[slow] ${done.method} ${done.path} ${done.status} ${Math.round(done.ms)}ms linked=${done.linked ? 1 : 0}`;
}

const WATCHED = new Set(['POST /api/auth/session', 'GET /api/chats']);

/** Watches `POST /api/auth/session` (linked browsers too) and `GET /api/chats`; the line carries no ids and no user data. */
export function watchSlowRequests(req: Request, res: Response, next: NextFunction): void {
  const path = req.originalUrl.split('?')[0]!;
  if (!WATCHED.has(`${req.method} ${path}`)) return next();
  const started = performance.now();
  res.on('finish', () => {
    const deviceId = String((req.body as { deviceId?: unknown } | undefined)?.deviceId ?? req.session?.deviceId ?? '');
    const line = slowRequestLine({ method: req.method, path, status: res.statusCode, ms: performance.now() - started, linked: esDispositivoVinculado(deviceId) });
    if (line) console.warn(line);
  });
  next();
}
